import { RowDataPacket } from 'mysql2/promise';
import { v4 as uuidv4 } from 'uuid';
import { executeSql, queryRows, toMysqlDate, toMysqlDateTime } from '../config/db';
import { OrderDTO, POStatus, StockMovementType } from '../types';
import { convertUnitQuantity } from '../utils/units';
import { notifyPurchasingStaff, resolveNotificationsForIngredient } from './notification.service';
import { realtimeService } from './realtime.service';
import { classifyExpiryLevel, sweepExpiredIngredients } from './waste.service';

export function shouldTriggerReorder(currentStock: number, reorderPoint: number): boolean {
  return currentStock <= reorderPoint;
}

export async function recordStockMovement(params: {
  ingredient_id: string;
  change_amount: number;
  unit: string;
  movement_type: StockMovementType;
  reference_id?: string | null;
  notes?: string;
}) {
  await executeSql(
    `INSERT INTO stock_movements (id, ingredient_id, change_amount, unit, movement_type, reference_id, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      uuidv4(),
      params.ingredient_id,
      Number(params.change_amount.toFixed(3)),
      params.unit,
      params.movement_type,
      params.reference_id || null,
      params.notes || '',
    ]
  );
}

export async function listStockMovements(limit = 40) {
  const rows = await queryRows<RowDataPacket>(
    `SELECT sm.id, sm.ingredient_id, i.name AS ingredient_name, sm.change_amount, sm.unit,
            sm.movement_type, sm.reference_id, sm.notes, sm.created_at
     FROM stock_movements sm
     JOIN ingredients i ON i.id = sm.ingredient_id
     ORDER BY sm.created_at DESC
     LIMIT ?`,
    [limit]
  );
  return rows.map((r) => ({
    id: String(r.id),
    ingredient_id: String(r.ingredient_id),
    ingredient_name: String(r.ingredient_name),
    change_amount: Number(r.change_amount),
    unit: String(r.unit),
    movement_type: r.movement_type as StockMovementType,
    reference_id: r.reference_id ? String(r.reference_id) : null,
    notes: String(r.notes || ''),
    created_at: r.created_at,
  }));
}

export async function listSuppliers() {
  return queryRows<RowDataPacket>(
    `SELECT id, name, contact_info, lead_time_days, created_at
     FROM suppliers
     ORDER BY name ASC`
  );
}

export async function createSupplier(data: {
  name: string;
  contact_info: string;
  lead_time_days: number;
}) {
  const id = uuidv4();
  await executeSql(
    `INSERT INTO suppliers (id, name, contact_info, lead_time_days) VALUES (?, ?, ?, ?)`,
    [id, data.name, data.contact_info, data.lead_time_days]
  );
  const rows = await queryRows<RowDataPacket>(`SELECT * FROM suppliers WHERE id = ?`, [id]);
  return rows[0];
}

export async function listIngredients(options?: { skipSweep?: boolean }) {
  if (!options?.skipSweep) {
    await sweepExpiredIngredients();
  }

  const [rows, recipeRows] = await Promise.all([
    queryRows<RowDataPacket>(
      `SELECT
          i.id,
          i.name,
          i.unit,
          i.unit_cost,
          i.current_stock,
          i.reorder_point,
          i.default_reorder_qty,
          i.nearest_expiry_date,
          DATEDIFF(i.nearest_expiry_date, CURDATE()) AS days_to_expiry,
          i.default_supplier_id,
          i.updated_at,
          s.name AS supplier_name,
          s.contact_info AS supplier_contact,
          s.lead_time_days AS supplier_lead_time_days
       FROM ingredients i
       LEFT JOIN suppliers s ON s.id = i.default_supplier_id
       ORDER BY
         (i.nearest_expiry_date IS NOT NULL AND DATEDIFF(i.nearest_expiry_date, CURDATE()) BETWEEN 0 AND 7 AND i.current_stock > 0) DESC,
         CASE
           WHEN i.nearest_expiry_date IS NOT NULL AND DATEDIFF(i.nearest_expiry_date, CURDATE()) BETWEEN 0 AND 7 AND i.current_stock > 0
             THEN DATEDIFF(i.nearest_expiry_date, CURDATE())
           ELSE 999999
         END ASC,
         (i.current_stock <= i.reorder_point) DESC,
         i.name ASC`
    ),
    queryRows<RowDataPacket>(
      `SELECT mi.ingredient_id, m.id AS menu_id, m.name AS menu_name, mi.quantity_per_portion, mi.unit
       FROM menu_ingredients mi
       JOIN menus m ON m.id = mi.menu_id
       WHERE m.deleted_at IS NULL
       ORDER BY m.name ASC`
    ),
  ]);

  const usageByIng = new Map<
    string,
    { menu_id: string; menu_name: string; quantity_per_portion: number; unit: string }[]
  >();
  for (const rec of recipeRows) {
    const ingId = String(rec.ingredient_id);
    const list = usageByIng.get(ingId) || [];
    list.push({
      menu_id: String(rec.menu_id),
      menu_name: String(rec.menu_name),
      quantity_per_portion: Number(rec.quantity_per_portion),
      unit: String(rec.unit),
    });
    usageByIng.set(ingId, list);
  }

  return rows.map((r) => {
    const id = String(r.id);
    const current = Number(r.current_stock);
    const rop = Number(r.reorder_point);
    const daysToExpiry =
      r.days_to_expiry !== null && r.days_to_expiry !== undefined
        ? Number(r.days_to_expiry)
        : null;
    const expiryLevel = current > 0 ? classifyExpiryLevel(daysToExpiry) : 'OK';

    return {
      id,
      name: String(r.name),
      unit: String(r.unit),
      unit_cost: Number(r.unit_cost),
      current_stock: current,
      reorder_point: rop,
      default_reorder_qty: Number(r.default_reorder_qty),
      nearest_expiry_date: r.nearest_expiry_date ? String(r.nearest_expiry_date) : null,
      default_supplier_id: r.default_supplier_id ? String(r.default_supplier_id) : null,
      updated_at: r.updated_at,
      supplier_name: r.supplier_name ? String(r.supplier_name) : null,
      supplier_contact: r.supplier_contact ? String(r.supplier_contact) : null,
      supplier_lead_time_days: r.supplier_lead_time_days ? Number(r.supplier_lead_time_days) : null,
      is_low_stock: shouldTriggerReorder(current, rop),
      days_to_expiry: daysToExpiry,
      expiry_level: expiryLevel,
      is_expiring_soon: current > 0 && daysToExpiry !== null && daysToExpiry >= 0 && daysToExpiry <= 7,
      used_in_menus: usageByIng.get(id) || [],
    };
  });
}

export async function createIngredient(data: {
  name: string;
  unit: string;
  unit_cost: number;
  current_stock: number;
  reorder_point: number;
  default_reorder_qty: number;
  nearest_expiry_date?: string | null;
  default_supplier_id?: string | null;
}) {
  const id = uuidv4();
  await executeSql(
    `INSERT INTO ingredients
      (id, name, unit, unit_cost, current_stock, reorder_point, default_reorder_qty, nearest_expiry_date, default_supplier_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      data.name,
      data.unit,
      data.unit_cost,
      data.current_stock,
      data.reorder_point,
      data.default_reorder_qty,
      data.nearest_expiry_date || null,
      data.default_supplier_id || null,
    ]
  );

  const poResult = await checkAndTriggerAutoReplenishment(id);
  const all = await listIngredients();
  realtimeService.broadcast('stock.updated', { ingredient_id: id });
  return {
    ingredient: all.find((i) => i.id === id),
    auto_po: poResult,
  };
}

/**
 * Checks whether an ingredient has hit/fallen below reorder_point.
 * If so, creates an idempotent PurchaseOrderDraft (at most 1 active draft per
 * ingredient per day) and dispatches alert STRICTLY to internal Purchasing staff.
 */
export async function checkAndTriggerAutoReplenishment(ingredientId: string) {
  const rows = await queryRows<RowDataPacket>(
    `SELECT i.*, s.name AS supplier_name, s.contact_info AS supplier_contact
     FROM ingredients i
     LEFT JOIN suppliers s ON s.id = i.default_supplier_id
     WHERE i.id = ?`,
    [ingredientId]
  );
  if (rows.length === 0) return null;

  const ing = rows[0];
  const currentStock = Number(ing.current_stock);
  const reorderPoint = Number(ing.reorder_point);

  if (!shouldTriggerReorder(currentStock, reorderPoint)) {
    return null;
  }

  const todayKey = toMysqlDate(new Date());
  const idempotencyKey = `AUTO-ROP-${ingredientId}-${todayKey}`;

  const existing = await queryRows<RowDataPacket>(
    `SELECT po.*, s.name AS supplier_name, s.contact_info AS supplier_contact
     FROM purchase_order_drafts po
     LEFT JOIN suppliers s ON s.id = po.supplier_id
     WHERE po.idempotency_key = ? AND po.status NOT IN ('RECEIVED', 'CANCELLED')`,
    [idempotencyKey]
  );
  if (existing.length > 0) {
    return { created: false, draft: formatPORow(existing[0]) };
  }

  const poId = uuidv4();
  const compactDate = todayKey.replace(/-/g, '');
  const countRows = await queryRows<RowDataPacket>(
    `SELECT COUNT(*) AS cnt FROM purchase_order_drafts WHERE DATE(created_at) = CURDATE()`
  );
  const seq = String(Number(countRows[0]?.cnt || 0) + 1).padStart(3, '0');
  const poNumber = `PO-${compactDate}-${seq}-${Math.floor(10 + Math.random() * 89)}`;

  const qty = Number(ing.default_reorder_qty || 10);
  const unitCost = Number(ing.unit_cost || 0);
  const estimatedTotal = Number((qty * unitCost).toFixed(2));

  const items = [
    {
      ingredient_id: ing.id,
      ingredient_name: ing.name,
      current_stock: currentStock,
      reorder_point: reorderPoint,
      qty,
      unit: ing.unit,
      unit_cost: unitCost,
      estimated_subtotal: estimatedTotal,
    },
  ];

  const nowStr = toMysqlDateTime(new Date());
  await executeSql(
    `INSERT INTO purchase_order_drafts
      (id, po_number, supplier_id, trigger_type, status, items_json, total_estimated_cost,
       notified_to_role, notification_channel, notification_status, idempotency_key, notified_at)
     VALUES (?, ?, ?, 'AUTO_REORDER', 'DRAFT', ?, ?, 'PURCHASING', 'IN_APP', 'DELIVERED', ?, ?)`,
    [
      poId,
      poNumber,
      ing.default_supplier_id || null,
      JSON.stringify(items),
      estimatedTotal,
      idempotencyKey,
      nowStr,
    ]
  );

  const title = `Stok Kritis: ${ing.name} (${currentStock} ${ing.unit})`;
  const message = `Stok ${ing.name} menyentuh batas reorder point (${currentStock} <= ${reorderPoint} ${ing.unit}). Draf ${poNumber} untuk ${qty} ${ing.unit} (ref. supplier: ${ing.supplier_name || 'Belum diatur'}) telah dibuat khusus untuk ditinjau staf purchasing.`;

  await notifyPurchasingStaff({
    poDraftId: poId,
    ingredientId: ing.id,
    title,
    message,
    channels: ['IN_APP', 'WHATSAPP', 'EMAIL'],
  });

  const createdRows = await queryRows<RowDataPacket>(
    `SELECT po.*, s.name AS supplier_name, s.contact_info AS supplier_contact
     FROM purchase_order_drafts po
     LEFT JOIN suppliers s ON s.id = po.supplier_id
     WHERE po.id = ?`,
    [poId]
  );

  const formatted = formatPORow(createdRows[0]);
  realtimeService.broadcast('purchase_order.draft_created', formatted);

  return { created: true, draft: formatted };
}

/**
 * Automatically deducts all menu recipe ingredients when an order is marked COMPLETED.
 * Respects per-item `excluded_ingredient_ids` checklist (excluded ingredients are NOT deducted),
 * converts recipe units (gram/ml/pcs) to inventory stock units (kg/liter/pcs), logs stock movements,
 * and triggers Auto-Replenishment PO Draft + Purchasing Staff alerts if stock crosses ROP.
 */
export async function deductStockForCompletedOrder(order: OrderDTO) {
  if (order.stock_deducted || order.items.length === 0) {
    return { already_deducted: order.stock_deducted, deducted: [], triggered_pos: [] };
  }

  const menuIds = Array.from(new Set(order.items.map((i) => i.menu_id)));
  const placeholders = menuIds.map(() => '?').join(',');
  const recipeRows = await queryRows<RowDataPacket>(
    `SELECT
        mi.menu_id,
        mi.ingredient_id,
        mi.quantity_per_portion,
        mi.unit AS recipe_unit,
        i.name AS ingredient_name,
        i.unit AS stock_unit,
        i.current_stock,
        i.reorder_point
     FROM menu_ingredients mi
     JOIN ingredients i ON i.id = mi.ingredient_id
     WHERE mi.menu_id IN (${placeholders})`,
    menuIds
  );

  const recipeByMenu = new Map<string, RowDataPacket[]>();
  for (const r of recipeRows) {
    const mid = String(r.menu_id);
    const list = recipeByMenu.get(mid) || [];
    list.push(r);
    recipeByMenu.set(mid, list);
  }

  const totals = new Map<
    string,
    {
      ingredient_id: string;
      ingredient_name: string;
      stock_unit: string;
      total_deduct: number;
      menu_labels: Set<string>;
    }
  >();

  for (const item of order.items) {
    const excludedSet = new Set(item.excluded_ingredient_ids || []);
    const ingredients = recipeByMenu.get(item.menu_id) || [];

    for (const mi of ingredients) {
      const ingId = String(mi.ingredient_id);
      if (excludedSet.has(ingId)) {
        continue;
      }

      const rawQty = Number(mi.quantity_per_portion) * item.quantity;
      const converted = convertUnitQuantity(rawQty, String(mi.recipe_unit), String(mi.stock_unit));
      const cur = totals.get(ingId);
      if (cur) {
        cur.total_deduct = Number((cur.total_deduct + converted).toFixed(3));
        cur.menu_labels.add(`${item.quantity}x ${item.menu_name}`);
      } else {
        totals.set(ingId, {
          ingredient_id: ingId,
          ingredient_name: String(mi.ingredient_name),
          stock_unit: String(mi.stock_unit),
          total_deduct: Number(converted.toFixed(3)),
          menu_labels: new Set([`${item.quantity}x ${item.menu_name}`]),
        });
      }
    }
  }

  const deducted: {
    ingredient_id: string;
    ingredient_name: string;
    deducted_amount: number;
    unit: string;
    remaining_stock: number;
    is_low_stock: boolean;
  }[] = [];
  const triggeredPos: unknown[] = [];

  for (const entry of totals.values()) {
    if (entry.total_deduct <= 0) continue;

    await executeSql(
      `UPDATE ingredients
       SET current_stock = GREATEST(0, ROUND(current_stock - ?, 3))
       WHERE id = ?`,
      [entry.total_deduct, entry.ingredient_id]
    );

    await recordStockMovement({
      ingredient_id: entry.ingredient_id,
      change_amount: -entry.total_deduct,
      unit: entry.stock_unit,
      movement_type: 'ORDER_COMPLETED',
      reference_id: order.id,
      notes: `Pengurangan otomatis pesanan selesai ${order.customer_label} (${Array.from(entry.menu_labels).join(', ')})`,
    });

    const updatedRows = await queryRows<RowDataPacket>(
      `SELECT current_stock, reorder_point FROM ingredients WHERE id = ?`,
      [entry.ingredient_id]
    );
    const remaining = Number(updatedRows[0]?.current_stock ?? 0);
    const rop = Number(updatedRows[0]?.reorder_point ?? 0);

    deducted.push({
      ingredient_id: entry.ingredient_id,
      ingredient_name: entry.ingredient_name,
      deducted_amount: entry.total_deduct,
      unit: entry.stock_unit,
      remaining_stock: remaining,
      is_low_stock: shouldTriggerReorder(remaining, rop),
    });

    const autoPo = await checkAndTriggerAutoReplenishment(entry.ingredient_id);
    if (autoPo?.created) {
      triggeredPos.push(autoPo.draft);
    }
  }

  await executeSql(
    `UPDATE orders SET stock_deducted = 1, stock_deducted_at = ? WHERE id = ?`,
    [toMysqlDateTime(new Date()), order.id]
  );

  realtimeService.broadcast('stock.updated', {
    reason: 'ORDER_COMPLETED',
    order_id: order.id,
    deducted_count: deducted.length,
  });

  return {
    already_deducted: false,
    deducted,
    triggered_pos: triggeredPos,
  };
}

export async function updateIngredientStock(
  ingredientId: string,
  payload: {
    current_stock?: number;
    delta?: number;
    reorder_point?: number;
    default_reorder_qty?: number;
    unit_cost?: number;
    nearest_expiry_date?: string | null;
  },
  options?: { skipMovementLog?: boolean; movementNote?: string; skipSweep?: boolean }
) {
  const existing = await queryRows<RowDataPacket>(`SELECT * FROM ingredients WHERE id = ?`, [
    ingredientId,
  ]);
  if (existing.length === 0) return null;

  const ing = existing[0];
  const prevStock = Number(ing.current_stock);
  let nextStock = prevStock;
  if (typeof payload.current_stock === 'number') {
    nextStock = Math.max(0, Number(payload.current_stock.toFixed(3)));
  } else if (typeof payload.delta === 'number') {
    nextStock = Math.max(0, Number((prevStock + payload.delta).toFixed(3)));
  }

  const nextRop =
    typeof payload.reorder_point === 'number' ? payload.reorder_point : Number(ing.reorder_point);
  const nextQty =
    typeof payload.default_reorder_qty === 'number'
      ? payload.default_reorder_qty
      : Number(ing.default_reorder_qty);
  const nextCost =
    typeof payload.unit_cost === 'number' ? payload.unit_cost : Number(ing.unit_cost);
  const nextExpiry =
    payload.nearest_expiry_date !== undefined
      ? payload.nearest_expiry_date
      : ing.nearest_expiry_date;

  await executeSql(
    `UPDATE ingredients
     SET current_stock = ?, reorder_point = ?, default_reorder_qty = ?, unit_cost = ?, nearest_expiry_date = ?
     WHERE id = ?`,
    [nextStock, nextRop, nextQty, nextCost, nextExpiry, ingredientId]
  );

  const actualDiff = Number((nextStock - prevStock).toFixed(3));
  if (!options?.skipMovementLog && actualDiff !== 0) {
    await recordStockMovement({
      ingredient_id: ingredientId,
      change_amount: actualDiff,
      unit: String(ing.unit),
      movement_type: 'MANUAL_ADJUST',
      notes: options?.movementNote || 'Penyesuaian stok manual dari dashboard',
    });
  }

  let autoPo = null;
  if (shouldTriggerReorder(nextStock, nextRop)) {
    autoPo = await checkAndTriggerAutoReplenishment(ingredientId);
  } else {
    // Stock is back above ROP -> automatically clear unread purchasing alerts for this ingredient
    await resolveNotificationsForIngredient(ingredientId);
  }

  realtimeService.broadcast('stock.updated', { ingredient_id: ingredientId });
  const all = await listIngredients({ skipSweep: options?.skipSweep });
  return {
    ingredient: all.find((i) => i.id === ingredientId),
    auto_po: autoPo,
  };
}

function formatPORow(row: RowDataPacket) {
  let items = [];
  try {
    items = typeof row.items_json === 'string' ? JSON.parse(row.items_json) : row.items_json;
  } catch {
    items = [];
  }
  return {
    id: row.id,
    po_number: row.po_number,
    supplier_id: row.supplier_id,
    supplier_name: row.supplier_name || null,
    supplier_contact: row.supplier_contact || null,
    trigger_type: row.trigger_type,
    status: row.status as POStatus,
    items,
    total_estimated_cost: Number(row.total_estimated_cost),
    notified_to_role: row.notified_to_role,
    notification_channel: row.notification_channel,
    notification_status: row.notification_status,
    created_at: row.created_at,
    notified_at: row.notified_at,
    updated_at: row.updated_at,
  };
}

export async function listPurchaseOrders(status?: string) {
  const params: unknown[] = [];
  let where = '';
  if (status) {
    where = 'WHERE po.status = ?';
    params.push(status);
  }
  const rows = await queryRows<RowDataPacket>(
    `SELECT po.*, s.name AS supplier_name, s.contact_info AS supplier_contact
     FROM purchase_order_drafts po
     LEFT JOIN suppliers s ON s.id = po.supplier_id
     ${where}
     ORDER BY po.created_at DESC
     LIMIT 100`,
    params
  );
  return rows.map(formatPORow);
}

export async function updatePurchaseOrderStatus(poId: string, status: POStatus) {
  const rows = await queryRows<RowDataPacket>(
    `SELECT po.*, s.name AS supplier_name, s.contact_info AS supplier_contact
     FROM purchase_order_drafts po
     LEFT JOIN suppliers s ON s.id = po.supplier_id
     WHERE po.id = ?`,
    [poId]
  );
  if (rows.length === 0) return null;

  const existing = formatPORow(rows[0]);
  await executeSql(`UPDATE purchase_order_drafts SET status = ? WHERE id = ?`, [status, poId]);

  if (status === 'RECEIVED' && existing.status !== 'RECEIVED') {
    for (const item of existing.items) {
      if (item.ingredient_id && Number(item.qty) > 0) {
        await executeSql(
          `UPDATE ingredients SET current_stock = ROUND(current_stock + ?, 3) WHERE id = ?`,
          [Number(item.qty), item.ingredient_id]
        );
        await recordStockMovement({
          ingredient_id: item.ingredient_id,
          change_amount: Number(item.qty),
          unit: item.unit || 'unit',
          movement_type: 'PO_RECEIVED',
          reference_id: poId,
          notes: `Barang diterima dari ${existing.po_number}`,
        });
        await resolveNotificationsForIngredient(item.ingredient_id);
      }
    }
    realtimeService.broadcast('stock.updated', { reason: 'PO_RECEIVED', po_id: poId });
  }

  const updated = await queryRows<RowDataPacket>(
    `SELECT po.*, s.name AS supplier_name, s.contact_info AS supplier_contact
     FROM purchase_order_drafts po
     LEFT JOIN suppliers s ON s.id = po.supplier_id
     WHERE po.id = ?`,
    [poId]
  );
  return formatPORow(updated[0]);
}

export async function resendPurchasingNotification(poId: string) {
  const rows = await queryRows<RowDataPacket>(
    `SELECT po.*, s.name AS supplier_name, s.contact_info AS supplier_contact
     FROM purchase_order_drafts po
     LEFT JOIN suppliers s ON s.id = po.supplier_id
     WHERE po.id = ?`,
    [poId]
  );
  if (rows.length === 0) return null;

  const po = formatPORow(rows[0]);
  const firstItem = po.items[0];
  const title = `Pengingat Draf ${po.po_number} untuk Staf Purchasing`;
  const message = `Mohon tinjau draf ${po.po_number} (${firstItem ? `${firstItem.ingredient_name} ${firstItem.qty} ${firstItem.unit}` : 'bahan kritis'}, estimasi Rp ${po.total_estimated_cost.toLocaleString('id-ID')}). Referensi supplier: ${po.supplier_name || '-'}.`;

  const res = await notifyPurchasingStaff({
    poDraftId: po.id,
    ingredientId: firstItem?.ingredient_id || null,
    title,
    message,
    channels: ['IN_APP', 'WHATSAPP', 'EMAIL'],
  });

  await executeSql(
    `UPDATE purchase_order_drafts
     SET notified_at = ?, notification_status = 'DELIVERED'
     WHERE id = ?`,
    [toMysqlDateTime(new Date()), poId]
  );

  return { po, notification: res };
}