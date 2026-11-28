import { RowDataPacket } from 'mysql2/promise';
import { v4 as uuidv4 } from 'uuid';
import { executeSql, queryRows, toMysqlDateTime, withTransaction } from '../config/db';
import { OrderDTO, OrderItemDTO, OrderSource, OrderStatus } from '../types';
import { maskCustomerLabel } from '../utils/masking';
import { recordStationPrepCompletion } from './analytics.service';
import { realtimeService } from './realtime.service';
import { deductStockForCompletedOrder } from './replenishment.service';
import { calculateOrderTiming, computePriorityScore, sortActiveQueue } from './scheduler.service';

async function attachItemsAndScore(orderRows: RowDataPacket[], now = new Date()): Promise<OrderDTO[]> {
  if (orderRows.length === 0) return [];

  const orderIds = orderRows.map((o) => o.id);
  const placeholders = orderIds.map(() => '?').join(',');
  const [itemRows, ingRows] = await Promise.all([
    queryRows<RowDataPacket>(
      `SELECT
          oi.id,
          oi.order_id,
          oi.menu_id,
          m.code AS menu_code,
          m.name AS menu_name,
          oi.station_id,
          ks.code AS station_code,
          ks.name AS station_name,
          m.standard_duration_minutes,
          m.prep_buffer_minutes,
          oi.quantity,
          oi.notes,
          oi.excluded_ingredient_ids
       FROM order_items oi
       JOIN menus m ON m.id = oi.menu_id
       JOIN kitchen_stations ks ON ks.id = oi.station_id
       WHERE oi.order_id IN (${placeholders})`,
      orderIds
    ),
    queryRows<RowDataPacket>(`SELECT id, name FROM ingredients`),
  ]);

  const ingNameMap = new Map<string, string>();
  for (const r of ingRows) {
    ingNameMap.set(String(r.id), String(r.name));
  }

  const itemsByOrder = new Map<string, OrderItemDTO[]>();
  for (const row of itemRows) {
    let excludedIds: string[] = [];
    if (row.excluded_ingredient_ids) {
      try {
        const parsed =
          typeof row.excluded_ingredient_ids === 'string'
            ? JSON.parse(row.excluded_ingredient_ids)
            : row.excluded_ingredient_ids;
        if (Array.isArray(parsed)) {
          excludedIds = parsed.map(String);
        }
      } catch {
        excludedIds = [];
      }
    }

    const excludedNames = excludedIds
      .map((id) => ingNameMap.get(id))
      .filter((v): v is string => Boolean(v));

    const list = itemsByOrder.get(row.order_id) || [];
    list.push({
      id: String(row.id),
      order_id: String(row.order_id),
      menu_id: String(row.menu_id),
      menu_code: String(row.menu_code),
      menu_name: String(row.menu_name),
      station_id: String(row.station_id),
      station_code: String(row.station_code),
      station_name: String(row.station_name),
      standard_duration_minutes: Number(row.standard_duration_minutes),
      prep_buffer_minutes: Number(row.prep_buffer_minutes),
      quantity: Number(row.quantity),
      notes: String(row.notes || ''),
      excluded_ingredient_ids: excludedIds,
      excluded_ingredient_names: excludedNames,
    });
    itemsByOrder.set(row.order_id, list);
  }

  return orderRows.map((o) => {
    const items = itemsByOrder.get(o.id) || [];
    const arrival = new Date(o.arrival_estimate);
    const startAt = new Date(o.start_at);
    const timing = calculateOrderTiming(arrival, items, o.source as OrderSource, now);
    const score = computePriorityScore(startAt, arrival, Number(o.manual_priority || 0), now);
    const secondsUntilStart = Math.round((startAt.getTime() - now.getTime()) / 1000);
    const stations = Array.from(new Set(items.map((i) => i.station_code)));

    return {
      id: String(o.id),
      external_order_id: o.external_order_id ? String(o.external_order_id) : null,
      customer_label: String(o.customer_label),
      arrival_estimate: arrival.toISOString(),
      status: o.status as OrderStatus,
      start_at: startAt.toISOString(),
      started_cooking_at: o.started_cooking_at ? new Date(o.started_cooking_at).toISOString() : null,
      ready_at: o.ready_at ? new Date(o.ready_at).toISOString() : null,
      completed_at: o.completed_at ? new Date(o.completed_at).toISOString() : null,
      stock_deducted: Boolean(o.stock_deducted),
      stock_deducted_at: o.stock_deducted_at ? new Date(o.stock_deducted_at).toISOString() : null,
      pause_reason: o.pause_reason ? String(o.pause_reason) : null,
      paused_from_status: o.paused_from_status || null,
      source: o.source as OrderSource,
      manual_priority: Number(o.manual_priority || 0),
      total_duration_minutes: timing.totalDurationMinutes,
      priority_score: Number(score.toFixed(2)),
      seconds_until_start: secondsUntilStart,
      is_overdue: o.status === 'QUEUE' && secondsUntilStart <= 0,
      is_near_start: o.status === 'QUEUE' && secondsUntilStart > 0 && secondsUntilStart <= 180,
      stations,
      items,
      created_at: new Date(o.created_at).toISOString(),
      updated_at: new Date(o.updated_at).toISOString(),
    };
  });
}

export async function listOrders(options?: {
  station?: string;
  includeHistory?: boolean;
  status?: string;
}): Promise<OrderDTO[]> {
  const statuses = options?.status
    ? [options.status]
    : options?.includeHistory
      ? ['QUEUE', 'COOKING', 'READY', 'PAUSED', 'COMPLETED', 'CANCELLED']
      : ['QUEUE', 'COOKING', 'READY', 'PAUSED'];

  const placeholders = statuses.map(() => '?').join(',');
  const rows = await queryRows<RowDataPacket>(
    `SELECT * FROM orders
     WHERE status IN (${placeholders})
     ORDER BY created_at DESC
     LIMIT 200`,
    statuses
  );

  let orders = await attachItemsAndScore(rows);

  if (options?.station && options.station.toUpperCase() !== 'ALL') {
    const filterCode = options.station.toUpperCase();
    orders = orders.filter((o) => o.stations.includes(filterCode));
  }

  const queueAndPaused = sortActiveQueue(
    orders.filter((o) => o.status === 'QUEUE' || o.status === 'PAUSED')
  );
  const cooking = orders
    .filter((o) => o.status === 'COOKING')
    .sort((a, b) => new Date(a.arrival_estimate).getTime() - new Date(b.arrival_estimate).getTime());
  const ready = orders
    .filter((o) => o.status === 'READY')
    .sort(
      (a, b) =>
        new Date(b.ready_at || b.updated_at).getTime() -
        new Date(a.ready_at || a.updated_at).getTime()
    );
  const history = orders
    .filter((o) => o.status === 'COMPLETED' || o.status === 'CANCELLED')
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());

  return [...queueAndPaused, ...cooking, ...ready, ...history];
}

export async function getOrderById(id: string): Promise<OrderDTO | null> {
  const rows = await queryRows<RowDataPacket>(`SELECT * FROM orders WHERE id = ?`, [id]);
  if (rows.length === 0) return null;
  const list = await attachItemsAndScore(rows);
  return list[0] || null;
}

export async function createOrder(params: {
  external_order_id?: string | null;
  idempotency_key?: string | null;
  customer_label: string;
  arrival_estimate?: string;
  source: OrderSource;
  manual_priority?: number;
  items: {
    menu_id: string;
    quantity: number;
    notes?: string;
    excluded_ingredient_ids?: string[];
  }[];
  created_by?: string;
}): Promise<{ order: OrderDTO; duplicate: boolean }> {
  if (params.idempotency_key) {
    const dup = await queryRows<RowDataPacket>(
      `SELECT id FROM orders WHERE idempotency_key = ?`,
      [params.idempotency_key]
    );
    if (dup.length > 0) {
      const existing = await getOrderById(dup[0].id);
      if (existing) return { order: existing, duplicate: true };
    }
  }

  if (params.external_order_id) {
    const dupExt = await queryRows<RowDataPacket>(
      `SELECT id FROM orders WHERE external_order_id = ?`,
      [params.external_order_id]
    );
    if (dupExt.length > 0) {
      const existing = await getOrderById(dupExt[0].id);
      if (existing) return { order: existing, duplicate: true };
    }
  }

  const allIngRows = await queryRows<RowDataPacket>(`SELECT id, name FROM ingredients`);
  const ingNameMap = new Map<string, string>(allIngRows.map((r) => [String(r.id), String(r.name)]));

  const resolvedItems: {
    menu_id: string;
    station_id: string;
    standard_duration_minutes: number;
    prep_buffer_minutes: number;
    quantity: number;
    notes: string;
    excluded_ingredient_ids: string[];
  }[] = [];

  for (const item of params.items) {
    const menuRows = await queryRows<RowDataPacket>(
      `SELECT id, station_id, standard_duration_minutes, prep_buffer_minutes
       FROM menus WHERE (id = ? OR code = ?) AND active = 1 LIMIT 1`,
      [item.menu_id, item.menu_id]
    );
    if (menuRows.length === 0) {
      throw new Error(`MENU_NOT_FOUND:${item.menu_id}`);
    }
    const m = menuRows[0];

    const recipeRows = await queryRows<RowDataPacket>(
      `SELECT ingredient_id FROM menu_ingredients WHERE menu_id = ?`,
      [m.id]
    );
    const validRecipeIngIds = new Set(recipeRows.map((r) => String(r.ingredient_id)));
    const excludedIds = Array.from(
      new Set((item.excluded_ingredient_ids || []).filter((id) => validRecipeIngIds.has(id)))
    );

    const exclusionText = excludedIds
      .map((id) => ingNameMap.get(id))
      .filter(Boolean)
      .map((name) => `Tanpa ${name}`)
      .join(', ');

    const finalNotes = exclusionText || item.notes || '';

    resolvedItems.push({
      menu_id: String(m.id),
      station_id: String(m.station_id),
      standard_duration_minutes: Number(m.standard_duration_minutes),
      prep_buffer_minutes: Number(m.prep_buffer_minutes),
      quantity: item.quantity,
      notes: finalNotes,
      excluded_ingredient_ids: excludedIds,
    });
  }

  const now = new Date();
  const maskedLabel = maskCustomerLabel(params.customer_label);
  const defaultArrival = new Date(
    now.getTime() +
      Math.max(...resolvedItems.map((i) => i.standard_duration_minutes + i.prep_buffer_minutes)) *
        60_000
  );
  const arrivalDate = params.arrival_estimate ? new Date(params.arrival_estimate) : defaultArrival;
  const timing = calculateOrderTiming(arrivalDate, resolvedItems, params.source, now);

  const orderId = uuidv4();
  await withTransaction(async (conn) => {
    await conn.execute(
      `INSERT INTO orders
        (id, external_order_id, idempotency_key, customer_label, arrival_estimate, status, start_at, source, manual_priority)
       VALUES (?, ?, ?, ?, ?, 'QUEUE', ?, ?, ?)`,
      [
        orderId,
        params.external_order_id || null,
        params.idempotency_key || null,
        maskedLabel,
        toMysqlDateTime(arrivalDate),
        toMysqlDateTime(timing.startAt),
        params.source,
        params.manual_priority || 0,
      ]
    );

    for (const ri of resolvedItems) {
      await conn.execute(
        `INSERT INTO order_items (id, order_id, menu_id, station_id, quantity, notes, excluded_ingredient_ids)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          uuidv4(),
          orderId,
          ri.menu_id,
          ri.station_id,
          ri.quantity,
          ri.notes,
          JSON.stringify(ri.excluded_ingredient_ids),
        ]
      );
    }

    await conn.execute(
      `INSERT INTO status_logs (id, order_id, station_id, from_status, to_status, duration_seconds, changed_by)
       VALUES (?, ?, ?, NULL, 'QUEUE', 0, ?)`,
      [uuidv4(), orderId, resolvedItems[0]?.station_id || null, params.created_by || 'system']
    );
  });

  const order = (await getOrderById(orderId))!;
  realtimeService.broadcast('order.created', order);
  return { order, duplicate: false };
}

export async function updateOrderStatus(
  orderId: string,
  nextStatus: Exclude<OrderStatus, 'PAUSED'>,
  changedBy: string
): Promise<{
  order: OrderDTO;
  stock_deduction?: Awaited<ReturnType<typeof deductStockForCompletedOrder>>;
} | null> {
  const existing = await getOrderById(orderId);
  if (!existing) return null;

  const now = new Date();
  const nowSql = toMysqlDateTime(now);
  const prevStatus = existing.status;

  let startedCookingAt = existing.started_cooking_at
    ? toMysqlDateTime(existing.started_cooking_at)
    : null;
  let readyAt = existing.ready_at ? toMysqlDateTime(existing.ready_at) : null;
  let completedAt = existing.completed_at ? toMysqlDateTime(existing.completed_at) : null;
  let durationSeconds: number | null = null;

  if (nextStatus === 'COOKING' && !startedCookingAt) {
    startedCookingAt = nowSql;
  }

  if (nextStatus === 'READY') {
    readyAt = nowSql;
    const cookStart = existing.started_cooking_at
      ? new Date(existing.started_cooking_at)
      : new Date(existing.created_at);
    durationSeconds = Math.max(1, Math.round((now.getTime() - cookStart.getTime()) / 1000));
  }

  if (nextStatus === 'COMPLETED') {
    completedAt = nowSql;
    if (!readyAt) readyAt = nowSql;
  }

  await executeSql(
    `UPDATE orders
     SET status = ?,
         started_cooking_at = ?,
         ready_at = ?,
         completed_at = ?,
         pause_reason = NULL,
         paused_from_status = NULL
     WHERE id = ?`,
    [nextStatus, startedCookingAt, readyAt, completedAt, orderId]
  );

  const stationIds = Array.from(new Set(existing.items.map((i) => i.station_id)));
  for (const stId of stationIds.length > 0 ? stationIds : [null]) {
    await executeSql(
      `INSERT INTO status_logs (id, order_id, station_id, from_status, to_status, duration_seconds, changed_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [uuidv4(), orderId, stId, prevStatus, nextStatus, durationSeconds, changedBy]
    );
  }

  if (nextStatus === 'READY' && durationSeconds !== null) {
    await recordStationPrepCompletion(stationIds, durationSeconds, now);
  }

  let stockDeduction: Awaited<ReturnType<typeof deductStockForCompletedOrder>> | undefined;
  if (nextStatus === 'COMPLETED' && !existing.stock_deducted) {
    stockDeduction = await deductStockForCompletedOrder(existing);
  }

  const updated = (await getOrderById(orderId))!;
  if (nextStatus === 'CANCELLED') {
    realtimeService.broadcast('order.cancelled', updated);
  } else {
    realtimeService.broadcast('order.status_changed', updated);
  }
  return { order: updated, stock_deduction: stockDeduction };
}

export async function pauseOrder(
  orderId: string,
  pauseReason: string,
  changedBy: string
): Promise<OrderDTO | null> {
  const existing = await getOrderById(orderId);
  if (!existing) return null;

  const fromStatus = existing.status === 'COOKING' ? 'COOKING' : 'QUEUE';
  await executeSql(
    `UPDATE orders SET status = 'PAUSED', pause_reason = ?, paused_from_status = ? WHERE id = ?`,
    [pauseReason, fromStatus, orderId]
  );

  await executeSql(
    `INSERT INTO status_logs (id, order_id, station_id, from_status, to_status, duration_seconds, changed_by)
     VALUES (?, ?, ?, ?, 'PAUSED', NULL, ?)`,
    [uuidv4(), orderId, existing.items[0]?.station_id || null, existing.status, changedBy]
  );

  const updated = (await getOrderById(orderId))!;
  realtimeService.broadcast('order.status_changed', updated);
  return updated;
}

export async function resumeOrder(orderId: string, changedBy: string): Promise<OrderDTO | null> {
  const existing = await getOrderById(orderId);
  if (!existing) return null;

  const targetStatus = existing.paused_from_status || 'QUEUE';
  await executeSql(
    `UPDATE orders SET status = ?, pause_reason = NULL, paused_from_status = NULL WHERE id = ?`,
    [targetStatus, orderId]
  );

  await executeSql(
    `INSERT INTO status_logs (id, order_id, station_id, from_status, to_status, duration_seconds, changed_by)
     VALUES (?, ?, ?, 'PAUSED', ?, NULL, ?)`,
    [uuidv4(), orderId, existing.items[0]?.station_id || null, targetStatus, changedBy]
  );

  const updated = (await getOrderById(orderId))!;
  realtimeService.broadcast('order.status_changed', updated);
  return updated;
}

export async function cancelByExternalId(
  externalOrderId: string,
  changedBy = 'partner-api'
): Promise<OrderDTO | null> {
  const rows = await queryRows<RowDataPacket>(
    `SELECT id FROM orders WHERE external_order_id = ? LIMIT 1`,
    [externalOrderId]
  );
  if (rows.length === 0) return null;
  const res = await updateOrderStatus(rows[0].id, 'CANCELLED', changedBy);
  return res?.order || null;
}

export async function recalculateActiveSchedules(): Promise<number> {
  const rows = await queryRows<RowDataPacket>(
    `SELECT * FROM orders WHERE status IN ('QUEUE', 'PAUSED')`
  );
  if (rows.length === 0) return 0;

  const orders = await attachItemsAndScore(rows);
  const now = new Date();
  let updatedCount = 0;

  for (const order of orders) {
    const timing = calculateOrderTiming(
      new Date(order.arrival_estimate),
      order.items,
      order.source,
      now
    );
    const newStartSql = toMysqlDateTime(timing.startAt);
    const oldStartSql = toMysqlDateTime(order.start_at);
    if (newStartSql !== oldStartSql) {
      await executeSql(`UPDATE orders SET start_at = ? WHERE id = ?`, [newStartSql, order.id]);
      updatedCount++;
    }
  }

  realtimeService.broadcast('schedule.recalculated', {
    recalculated_at: now.toISOString(),
    updated_orders: updatedCount,
  });

  return updatedCount;
}
