import { RowDataPacket } from 'mysql2/promise';
import { v4 as uuidv4 } from 'uuid';
import { executeSql, queryRows, toMysqlDate } from '../config/db';
import { ExpiryAlertLevel, WasteReason } from '../types';
import { convertUnitQuantity } from '../utils/units';
import { realtimeService } from './realtime.service';
import { recordStockMovement, updateIngredientStock } from './replenishment.service';

export function calculateWasteLoss(quantityWasted: number, unitCost: number): number {
  return Number((quantityWasted * unitCost).toFixed(2));
}

export function classifyExpiryLevel(daysLeft: number | null): ExpiryAlertLevel {
  if (daysLeft === null) return 'OK';
  if (daysLeft < 0) return 'EXPIRED';
  if (daysLeft <= 3) return 'RED';
  if (daysLeft <= 7) return 'YELLOW';
  return 'OK';
}

let activeExpirySweep: Promise<number> | null = null;

/**
 * Automatically moves any ingredient whose nearest_expiry_date is past today (< CURDATE())
 * and still has current_stock > 0 into food_waste_logs with reason = 'EXPIRED',
 * deducts its stock to 0, records stock_movements, and triggers auto-replenishment.
 */
export async function sweepExpiredIngredients(): Promise<number> {
  if (activeExpirySweep) return activeExpirySweep;

  activeExpirySweep = (async () => {
    const expiredRows = await queryRows<RowDataPacket>(
      `SELECT id, name, current_stock, unit, nearest_expiry_date
       FROM ingredients
       WHERE nearest_expiry_date IS NOT NULL
         AND DATEDIFF(nearest_expiry_date, CURDATE()) < 0
         AND current_stock > 0`
    );

    if (expiredRows.length === 0) return 0;

    let processed = 0;
    for (const row of expiredRows) {
      const qty = Number(row.current_stock);
      if (qty <= 0) continue;

      const expDateStr = toMysqlDate(row.nearest_expiry_date);
      await recordFoodWaste({
        ingredient_id: String(row.id),
        quantity_wasted: qty,
        unit: String(row.unit),
        reason: 'EXPIRED',
        recorded_by: 'Sistem (Otomatis Kedaluwarsa)',
        notes: `Otomatis kedaluwarsa melewati tanggal ${expDateStr}`,
        skipSweep: true,
      });
      processed++;
    }

    return processed;
  })();

  try {
    return await activeExpirySweep;
  } finally {
    activeExpirySweep = null;
  }
}

export async function recordFoodWaste(params: {
  ingredient_id: string;
  menu_id?: string | null;
  quantity_wasted: number;
  unit?: string;
  reason: WasteReason;
  recorded_by: string;
  notes?: string;
  skipSweep?: boolean;
}) {
  const ingRows = await queryRows<RowDataPacket>(`SELECT * FROM ingredients WHERE id = ?`, [
    params.ingredient_id,
  ]);
  if (ingRows.length === 0) {
    throw new Error('INGREDIENT_NOT_FOUND');
  }

  const ing = ingRows[0];
  const stockUnit = String(ing.unit);
  const inputUnit = params.unit || stockUnit;
  const qtyInStockUnit = convertUnitQuantity(params.quantity_wasted, inputUnit, stockUnit);

  const unitCostSnapshot = Number(ing.unit_cost);
  const estimatedLoss = calculateWasteLoss(qtyInStockUnit, unitCostSnapshot);
  const id = uuidv4();

  await executeSql(
    `INSERT INTO food_waste_logs
      (id, ingredient_id, menu_id, quantity_wasted, unit, reason, unit_cost_snapshot, estimated_loss_amount, recorded_by, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      ing.id,
      params.menu_id || null,
      qtyInStockUnit,
      stockUnit,
      params.reason,
      unitCostSnapshot,
      estimatedLoss,
      params.recorded_by,
      params.notes || '',
    ]
  );

  await recordStockMovement({
    ingredient_id: String(ing.id),
    change_amount: -qtyInStockUnit,
    unit: stockUnit,
    movement_type: 'FOOD_WASTE',
    reference_id: id,
    notes: `Food waste (${params.reason}): ${params.notes || ing.name}`,
  });

  // Deduct wasted stock and check if reorder_point was crossed (auto-PO -> purchasing staff!)
  const stockUpdate = await updateIngredientStock(
    String(ing.id),
    { delta: -qtyInStockUnit },
    { skipMovementLog: true, skipSweep: params.skipSweep }
  );

  const createdRows = await queryRows<RowDataPacket>(
    `SELECT w.*, i.name AS ingredient_name, m.name AS menu_name
     FROM food_waste_logs w
     JOIN ingredients i ON i.id = w.ingredient_id
     LEFT JOIN menus m ON m.id = w.menu_id
     WHERE w.id = ?`,
    [id]
  );

  const wasteRecord = {
    ...createdRows[0],
    quantity_wasted: Number(createdRows[0].quantity_wasted),
    unit_cost_snapshot: Number(createdRows[0].unit_cost_snapshot),
    estimated_loss_amount: Number(createdRows[0].estimated_loss_amount),
  };

  realtimeService.broadcast('waste.recorded', wasteRecord);

  return {
    waste: wasteRecord,
    stock_update: stockUpdate,
  };
}

/**
 * Records menu-level cooking failure waste (e.g., 1 portion Nasi Goreng failed):
 * explodes the menu's ingredient recipe, logs food waste for every ingredient,
 * deducts stocks, and triggers Auto-Replenishment if any ingredient hits ROP.
 */
export async function recordMenuCookingWaste(params: {
  menu_id: string;
  portions_wasted: number;
  reason: WasteReason;
  recorded_by: string;
  notes?: string;
}) {
  const menuRows = await queryRows<RowDataPacket>(`SELECT id, name FROM menus WHERE id = ?`, [
    params.menu_id,
  ]);
  if (menuRows.length === 0) {
    throw new Error('MENU_NOT_FOUND');
  }
  const menu = menuRows[0];

  const recipeRows = await queryRows<RowDataPacket>(
    `SELECT mi.ingredient_id, mi.quantity_per_portion, mi.unit
     FROM menu_ingredients mi
     WHERE mi.menu_id = ?`,
    [params.menu_id]
  );
  if (recipeRows.length === 0) {
    throw new Error('MENU_HAS_NO_INGREDIENTS');
  }

  const results = [];
  let totalLoss = 0;
  const triggeredPos = [];

  for (const r of recipeRows) {
    const qtyTotal = Number(r.quantity_per_portion) * params.portions_wasted;
    const res = await recordFoodWaste({
      ingredient_id: String(r.ingredient_id),
      menu_id: String(menu.id),
      quantity_wasted: qtyTotal,
      unit: String(r.unit),
      reason: params.reason,
      recorded_by: params.recorded_by,
      notes: `${params.portions_wasted}x ${menu.name}${params.notes ? ` — ${params.notes}` : ''}`,
    });
    results.push(res.waste);
    totalLoss += res.waste.estimated_loss_amount;
    if (res.stock_update?.auto_po?.created) {
      triggeredPos.push(res.stock_update.auto_po.draft);
    }
  }

  return {
    menu_id: String(menu.id),
    menu_name: String(menu.name),
    portions_wasted: params.portions_wasted,
    total_loss_amount: Number(totalLoss.toFixed(2)),
    waste_logs: results,
    triggered_pos: triggeredPos,
  };
}

export async function listFoodWasteLogs(filters?: { days?: number; reason?: string }) {
  await sweepExpiredIngredients();
  const days = filters?.days ?? 30;
  const params: unknown[] = [days];
  let reasonClause = '';
  if (filters?.reason && filters.reason !== 'ALL') {
    reasonClause = 'AND w.reason = ?';
    params.push(filters.reason);
  }

  const rows = await queryRows<RowDataPacket>(
    `SELECT w.*, i.name AS ingredient_name, m.name AS menu_name
     FROM food_waste_logs w
     JOIN ingredients i ON i.id = w.ingredient_id
     LEFT JOIN menus m ON m.id = w.menu_id
     WHERE w.recorded_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
     ${reasonClause}
     ORDER BY w.recorded_at DESC
     LIMIT 200`,
    params
  );

  return rows.map((r) => ({
    ...r,
    quantity_wasted: Number(r.quantity_wasted),
    unit_cost_snapshot: Number(r.unit_cost_snapshot),
    estimated_loss_amount: Number(r.estimated_loss_amount),
    menu_name: r.menu_name ? String(r.menu_name) : null,
  }));
}

export async function getFoodWasteReport(days = 7) {
  await sweepExpiredIngredients();
  const reasonRows = await queryRows<RowDataPacket>(
    `SELECT
        reason,
        COUNT(*) AS incidents_count,
        ROUND(SUM(estimated_loss_amount), 2) AS total_loss
     FROM food_waste_logs
     WHERE recorded_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
     GROUP BY reason
     ORDER BY total_loss DESC`,
    [days]
  );

  const topDriverRows = await queryRows<RowDataPacket>(
    `SELECT
        w.ingredient_id,
        i.name AS ingredient_name,
        i.unit,
        i.default_reorder_qty,
        COUNT(*) AS incidents_count,
        ROUND(SUM(w.quantity_wasted), 3) AS total_quantity_wasted,
        ROUND(SUM(w.estimated_loss_amount), 2) AS total_loss
     FROM food_waste_logs w
     JOIN ingredients i ON i.id = w.ingredient_id
     WHERE w.recorded_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
     GROUP BY w.ingredient_id, i.name, i.unit, i.default_reorder_qty
     ORDER BY total_loss DESC
     LIMIT 5`,
    [days]
  );

  const dailyTrendRows = await queryRows<RowDataPacket>(
    `SELECT
        DATE(recorded_at) AS report_date,
        COUNT(*) AS incidents_count,
        ROUND(SUM(estimated_loss_amount), 2) AS total_loss
     FROM food_waste_logs
     WHERE recorded_at >= DATE_SUB(NOW(), INTERVAL ? DAY)
     GROUP BY DATE(recorded_at)
     ORDER BY report_date ASC`,
    [days]
  );

  const expiringRows = await queryRows<RowDataPacket>(
    `SELECT id, name, current_stock, unit, unit_cost, nearest_expiry_date,
            DATEDIFF(nearest_expiry_date, CURDATE()) AS days_left
     FROM ingredients
     WHERE nearest_expiry_date IS NOT NULL
       AND DATEDIFF(nearest_expiry_date, CURDATE()) >= 0
       AND DATEDIFF(nearest_expiry_date, CURDATE()) <= 7
       AND current_stock > 0
     ORDER BY days_left ASC, nearest_expiry_date ASC, name ASC`
  );

  const totalLoss = reasonRows.reduce((sum, r) => sum + Number(r.total_loss || 0), 0);
  const totalIncidents = reasonRows.reduce((sum, r) => sum + Number(r.incidents_count || 0), 0);

  const recommendations = topDriverRows.map((d) => {
    const wastedQty = Number(d.total_quantity_wasted);
    const defaultReorder = Number(d.default_reorder_qty || 10);
    const suggestedReductionPct = Math.min(
      35,
      Math.max(10, Math.round((wastedQty / defaultReorder) * 100))
    );
    const suggestedNextQty = Math.max(
      1,
      Number((defaultReorder * (1 - suggestedReductionPct / 100)).toFixed(1))
    );
    return {
      ingredient_id: d.ingredient_id,
      ingredient_name: d.ingredient_name,
      total_wasted: wastedQty,
      unit: d.unit,
      total_loss: Number(d.total_loss),
      suggested_reduction_pct: suggestedReductionPct,
      suggested_next_week_qty: suggestedNextQty,
      action_text: `Kurangi porsi pembelian ${d.ingredient_name} minggu depan sebesar ~${suggestedReductionPct}% (menjadi ${suggestedNextQty} ${d.unit}) untuk menekan kebocoran food cost Rp ${Number(d.total_loss).toLocaleString('id-ID')}.`,
    };
  });

  const mappedExpiring = expiringRows.map((e) => {
    const daysLeft = Number(e.days_left);
    return {
      id: String(e.id),
      name: String(e.name),
      current_stock: Number(e.current_stock),
      unit: String(e.unit),
      potential_loss: Number((Number(e.current_stock) * Number(e.unit_cost)).toFixed(2)),
      nearest_expiry_date: String(e.nearest_expiry_date),
      days_left: daysLeft,
      expiry_level: classifyExpiryLevel(daysLeft),
    };
  });

  return {
    period_days: days,
    summary: {
      total_loss_amount: Number(totalLoss.toFixed(2)),
      total_incidents: totalIncidents,
      expiring_soon_count: mappedExpiring.length,
      expiring_red_count: mappedExpiring.filter((e) => e.expiry_level === 'RED').length,
      expiring_yellow_count: mappedExpiring.filter((e) => e.expiry_level === 'YELLOW').length,
    },
    by_reason: reasonRows.map((r) => ({
      reason: r.reason,
      incidents_count: Number(r.incidents_count),
      total_loss: Number(r.total_loss),
      share_pct: totalLoss > 0 ? Math.round((Number(r.total_loss) / totalLoss) * 100) : 0,
    })),
    top_drivers: topDriverRows.map((d) => ({
      ingredient_id: d.ingredient_id,
      ingredient_name: d.ingredient_name,
      unit: d.unit,
      incidents_count: Number(d.incidents_count),
      total_quantity_wasted: Number(d.total_quantity_wasted),
      total_loss: Number(d.total_loss),
    })),
    daily_trend: dailyTrendRows.map((t) => ({
      date: t.report_date,
      incidents_count: Number(t.incidents_count),
      total_loss: Number(t.total_loss),
    })),
    expiring_soon: mappedExpiring,
    recommendations,
  };
}
