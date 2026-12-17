import { RowDataPacket } from 'mysql2/promise';
import { v4 as uuidv4 } from 'uuid';
import { executeSql, queryRows, withTransaction } from '../config/db';
import { MenuIngredientDTO, MenuRecord } from '../types';
import { convertUnitQuantity } from '../utils/units';
import { recalculateActiveSchedules } from './order.service';
import { realtimeService } from './realtime.service';
import { classifyExpiryLevel } from './waste.service';

export async function listStations() {
  const rows = await queryRows<RowDataPacket>(
    `SELECT id, code, name, target_prep_minutes, bottleneck_threshold_pct, active
     FROM kitchen_stations
     ORDER BY code ASC`
  );
  return rows.map((r) => ({
    id: String(r.id),
    code: String(r.code),
    name: String(r.name),
    target_prep_minutes: Number(r.target_prep_minutes),
    bottleneck_threshold_pct: Number(r.bottleneck_threshold_pct),
    active: Boolean(r.active),
  }));
}

export async function listMenus(includeInactive = true): Promise<MenuRecord[]> {
  const where = includeInactive
    ? 'WHERE m.deleted_at IS NULL'
    : 'WHERE m.deleted_at IS NULL AND m.active = 1';

  const [rows, ingRows] = await Promise.all([
    queryRows<RowDataPacket>(
      `SELECT
          m.id,
          m.code,
          m.name,
          m.station_id,
          ks.code AS station_code,
          ks.name AS station_name,
          m.standard_duration_minutes,
          m.prep_buffer_minutes,
          m.active
       FROM menus m
       JOIN kitchen_stations ks ON ks.id = m.station_id
       ${where}
       ORDER BY ks.code ASC, m.name ASC`
    ),
    queryRows<RowDataPacket>(
      `SELECT
          mi.id,
          mi.menu_id,
          mi.ingredient_id,
          i.name AS ingredient_name,
          mi.quantity_per_portion,
          mi.unit,
          i.unit AS stock_unit,
          i.current_stock,
          i.reorder_point,
          i.unit_cost,
          DATEDIFF(i.nearest_expiry_date, CURDATE()) AS days_to_expiry,
          mi.is_removable
       FROM menu_ingredients mi
       JOIN ingredients i ON i.id = mi.ingredient_id
       ORDER BY mi.is_removable ASC, i.name ASC`
    ),
  ]);

  const byMenu = new Map<string, MenuIngredientDTO[]>();
  for (const r of ingRows) {
    const mid = String(r.menu_id);
    const list = byMenu.get(mid) || [];
    const currentStock = Number(r.current_stock);
    const rop = Number(r.reorder_point);
    const daysToExpiry =
      r.days_to_expiry !== null && r.days_to_expiry !== undefined
        ? Number(r.days_to_expiry)
        : null;
    const expiryLevel = currentStock > 0 ? classifyExpiryLevel(daysToExpiry) : 'OK';
    list.push({
      id: String(r.id),
      menu_id: mid,
      ingredient_id: String(r.ingredient_id),
      ingredient_name: String(r.ingredient_name),
      quantity_per_portion: Number(r.quantity_per_portion),
      unit: String(r.unit),
      stock_unit: String(r.stock_unit),
      current_stock: currentStock,
      unit_cost: Number(r.unit_cost),
      is_low_stock: currentStock <= rop,
      is_removable: Boolean(r.is_removable),
      days_to_expiry: daysToExpiry,
      expiry_level: expiryLevel,
    });
    byMenu.set(mid, list);
  }

  return rows.map((r) => {
    const id = String(r.id);
    const ingredients = byMenu.get(id) || [];

    let minPortions: number | null = null;
    for (const mi of ingredients) {
      const perPortionInStockUnit = convertUnitQuantity(
        mi.quantity_per_portion,
        mi.unit,
        mi.stock_unit
      );
      if (perPortionInStockUnit > 0) {
        const possible = Math.floor(mi.current_stock / perPortionInStockUnit);
        minPortions = minPortions === null ? possible : Math.min(minPortions, possible);
      }
    }

    return {
      id,
      code: String(r.code),
      name: String(r.name),
      station_id: String(r.station_id),
      station_code: String(r.station_code),
      station_name: String(r.station_name),
      standard_duration_minutes: Number(r.standard_duration_minutes),
      prep_buffer_minutes: Number(r.prep_buffer_minutes),
      active: Boolean(r.active),
      ingredients,
      estimated_portions_available: minPortions,
      has_low_stock_ingredient: ingredients.some((mi) => mi.is_low_stock),
    };
  });
}

export async function replaceMenuIngredients(
  menuId: string,
  ingredients: {
    ingredient_id: string;
    quantity_per_portion: number;
    unit: string;
    is_removable?: boolean;
  }[]
) {
  const rows = await queryRows<RowDataPacket>(
    `SELECT id FROM menus WHERE id = ? AND deleted_at IS NULL`,
    [menuId]
  );
  if (rows.length === 0) return null;

  await withTransaction(async (conn) => {
    await conn.execute(`DELETE FROM menu_ingredients WHERE menu_id = ?`, [menuId]);
    for (const ing of ingredients) {
      await conn.execute(
        `INSERT INTO menu_ingredients (id, menu_id, ingredient_id, quantity_per_portion, unit, is_removable)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          uuidv4(),
          menuId,
          ing.ingredient_id,
          ing.quantity_per_portion,
          ing.unit,
          ing.is_removable === false ? 0 : 1,
        ]
      );
    }
  });

  const all = await listMenus(true);
  const updated = all.find((m) => m.id === menuId) || null;
  realtimeService.broadcast('menu.updated', updated);
  return updated;
}

export async function createMenu(data: {
  code?: string;
  name: string;
  station_id: string;
  standard_duration_minutes: number;
  prep_buffer_minutes: number;
  active?: boolean;
  ingredients?: {
    ingredient_id: string;
    quantity_per_portion: number;
    unit: string;
    is_removable?: boolean;
  }[];
}) {
  const id = uuidv4();
  const slug =
    data.code ||
    `${data.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')}-${Date.now().toString(36).slice(-4)}`;

  await executeSql(
    `INSERT INTO menus (id, code, name, station_id, standard_duration_minutes, prep_buffer_minutes, active)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      slug,
      data.name,
      data.station_id,
      data.standard_duration_minutes,
      data.prep_buffer_minutes,
      data.active === false ? 0 : 1,
    ]
  );

  if (data.ingredients && data.ingredients.length > 0) {
    await replaceMenuIngredients(id, data.ingredients);
  }

  const all = await listMenus(true);
  const created = all.find((m) => m.id === id);
  realtimeService.broadcast('menu.updated', created);
  return created;
}

export async function updateMenu(
  id: string,
  data: {
    name?: string;
    station_id?: string;
    standard_duration_minutes?: number;
    prep_buffer_minutes?: number;
    active?: boolean;
    ingredients?: {
      ingredient_id: string;
      quantity_per_portion: number;
      unit: string;
      is_removable?: boolean;
    }[];
  }
) {
  const rows = await queryRows<RowDataPacket>(
    `SELECT * FROM menus WHERE id = ? AND deleted_at IS NULL`,
    [id]
  );
  if (rows.length === 0) return null;

  const existing = rows[0];
  const nextName = data.name ?? existing.name;
  const nextStation = data.station_id ?? existing.station_id;
  const nextDuration = data.standard_duration_minutes ?? Number(existing.standard_duration_minutes);
  const nextBuffer = data.prep_buffer_minutes ?? Number(existing.prep_buffer_minutes);
  const nextActive = data.active !== undefined ? (data.active ? 1 : 0) : Number(existing.active);

  await executeSql(
    `UPDATE menus
     SET name = ?, station_id = ?, standard_duration_minutes = ?, prep_buffer_minutes = ?, active = ?
     WHERE id = ? AND deleted_at IS NULL`,
    [nextName, nextStation, nextDuration, nextBuffer, nextActive, id]
  );

  if (data.ingredients !== undefined) {
    await replaceMenuIngredients(id, data.ingredients);
  }

  const durationChanged =
    nextDuration !== Number(existing.standard_duration_minutes) ||
    nextBuffer !== Number(existing.prep_buffer_minutes);

  if (durationChanged) {
    await recalculateActiveSchedules();
  }

  const all = await listMenus(true);
  const updated = all.find((m) => m.id === id);
  realtimeService.broadcast('menu.updated', updated);
  return updated;
}

export async function deleteMenu(id: string) {
  const rows = await queryRows<RowDataPacket>(
    `SELECT id, name FROM menus WHERE id = ? AND deleted_at IS NULL`,
    [id]
  );
  if (rows.length === 0) return null;

  // Soft delete: menonaktifkan menu & mengisi deleted_at
  // sehingga riwayat masak (order_items & status_logs) tetap utuh
  await executeSql(
    `UPDATE menus
     SET active = 0, deleted_at = NOW()
     WHERE id = ? AND deleted_at IS NULL`,
    [id]
  );

  realtimeService.broadcast('menu.updated', { id, deleted: true });
  return { id, name: String(rows[0].name), deleted: true };
}