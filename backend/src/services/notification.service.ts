import { RowDataPacket } from 'mysql2/promise';
import { v4 as uuidv4 } from 'uuid';
import { executeSql, queryRows } from '../config/db';
import { env } from '../config/env';
import { NotificationChannel } from '../types';
import { logger } from '../utils/logger';
import { realtimeService } from './realtime.service';

export interface PurchasingNotificationRecord {
  id: string;
  po_draft_id: string | null;
  ingredient_id: string | null;
  title: string;
  message: string;
  channel: NotificationChannel;
  recipient: string;
  delivery_status: 'DELIVERED' | 'FAILED' | 'LOGGED_MOCK';
  is_read: boolean;
  created_at: string;
}

/**
 * Sends critical stock & Purchase Order Draft alerts strictly to internal
 * Purchasing staff (in-app real-time dashboard + logged mock WhatsApp/Email
 * to internal purchasing contacts). Never sends messages to external suppliers.
 */
export async function notifyPurchasingStaff(params: {
  poDraftId: string | null;
  ingredientId: string | null;
  title: string;
  message: string;
  channels?: NotificationChannel[];
}): Promise<{
  channelUsed: NotificationChannel;
  status: 'DELIVERED' | 'FAILED';
  dispatches: PurchasingNotificationRecord[];
}> {
  const channels = params.channels ?? ['IN_APP', 'WHATSAPP', 'EMAIL'];
  const dispatches: PurchasingNotificationRecord[] = [];

  for (const channel of channels) {
    const id = uuidv4();
    let recipient = 'Staf Purchasing (Dashboard Internal)';
    let deliveryStatus: 'DELIVERED' | 'FAILED' | 'LOGGED_MOCK' = 'DELIVERED';

    if (channel === 'WHATSAPP') {
      recipient = env.purchasingAlertWhatsApp.join(', ') || 'purchasing-wa';
      deliveryStatus = 'LOGGED_MOCK';
      logger.info('Purchasing WhatsApp alert dispatched (internal purchasing only)', {
        recipient,
        poDraftId: params.poDraftId,
        title: params.title,
      });
    } else if (channel === 'EMAIL') {
      recipient = env.purchasingAlertEmails.join(', ') || 'purchasing@dapurku.local';
      deliveryStatus = 'LOGGED_MOCK';
      logger.info('Purchasing Email alert dispatched (internal purchasing only)', {
        recipient,
        poDraftId: params.poDraftId,
        title: params.title,
      });
    }

    await executeSql(
      `INSERT INTO purchasing_notifications
        (id, po_draft_id, ingredient_id, title, message, channel, recipient, delivery_status, is_read)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      [
        id,
        params.poDraftId,
        params.ingredientId,
        params.title,
        params.message,
        channel,
        recipient,
        deliveryStatus,
      ]
    );

    dispatches.push({
      id,
      po_draft_id: params.poDraftId,
      ingredient_id: params.ingredientId,
      title: params.title,
      message: params.message,
      channel,
      recipient,
      delivery_status: deliveryStatus,
      is_read: false,
      created_at: new Date().toISOString(),
    });
  }

  realtimeService.broadcast('stock.low_alert', {
    po_draft_id: params.poDraftId,
    ingredient_id: params.ingredientId,
    title: params.title,
    message: params.message,
    target_role: 'PURCHASING',
  });

  return {
    channelUsed: channels[0] || 'IN_APP',
    status: 'DELIVERED',
    dispatches,
  };
}

export async function listPurchasingNotifications(limit = 30) {
  const rows = await queryRows<RowDataPacket>(
    `SELECT id, po_draft_id, ingredient_id, title, message, channel, recipient, delivery_status, is_read, created_at
     FROM purchasing_notifications
     ORDER BY created_at DESC
     LIMIT ?`,
    [limit]
  );

  return rows.map((r) => ({
    ...r,
    is_read: Boolean(r.is_read),
  }));
}

export async function markNotificationRead(id: string) {
  await executeSql(`UPDATE purchasing_notifications SET is_read = 1 WHERE id = ?`, [id]);
  realtimeService.broadcast('stock.updated', { notification_read: id });
}

export async function markAllNotificationsRead() {
  await executeSql(`UPDATE purchasing_notifications SET is_read = 1 WHERE is_read = 0`);
  realtimeService.broadcast('stock.updated', { notifications_cleared: true });
}

/**
 * Automatically resolves unread purchasing alerts when an ingredient's stock
 * is replenished back above its reorder point (or when no low-stock items remain).
 */
export async function resolveNotificationsForIngredient(ingredientId: string) {
  await executeSql(
    `UPDATE purchasing_notifications
     SET is_read = 1
     WHERE ingredient_id = ? AND is_read = 0`,
    [ingredientId]
  );

  // Also clear any legacy/orphan unread notifications if there are currently 0 low-stock ingredients
  const lowRows = await queryRows<RowDataPacket>(
    `SELECT COUNT(*) AS cnt FROM ingredients WHERE current_stock <= reorder_point`
  );
  if (Number(lowRows[0]?.cnt || 0) === 0) {
    await executeSql(`UPDATE purchasing_notifications SET is_read = 1 WHERE is_read = 0`);
  }
}