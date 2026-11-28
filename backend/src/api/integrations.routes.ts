import { Router } from 'express';
import { authenticatePartnerApiKey } from '../middleware/auth.middleware';
import { cancelByExternalId, createOrder } from '../services/order.service';
import { inboundOrderSchema } from '../validators/schemas';

const router = Router();

router.post('/orders', authenticatePartnerApiKey, async (req, res, next) => {
  try {
    const parsed = inboundOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Payload pesanan integrasi tidak valid.',
        details: parsed.error.flatten(),
      });
    }

    const idempotencyKey =
      (req.headers['idempotency-key'] as string | undefined) ||
      (req.headers['x-idempotency-key'] as string | undefined) ||
      null;

    const result = await createOrder({
      external_order_id: parsed.data.external_order_id,
      idempotency_key: idempotencyKey,
      customer_label: parsed.data.customer_label,
      arrival_estimate: parsed.data.arrival_estimate,
      source: parsed.data.source,
      items: parsed.data.items,
      created_by: 'partner-reservation-api',
    });

    return res.status(result.duplicate ? 200 : 201).json({
      duplicate: result.duplicate,
      order: result.order,
    });
  } catch (err: unknown) {
    if (err instanceof Error && err.message.startsWith('MENU_NOT_FOUND:')) {
      return res.status(400).json({
        error: 'MENU_NOT_FOUND',
        message: `Menu tidak ditemukan atau tidak aktif: ${err.message.split(':')[1]}`,
      });
    }
    return next(err);
  }
});

router.post('/orders/:external_order_id/cancel', authenticatePartnerApiKey, async (req, res, next) => {
  try {
    const cancelled = await cancelByExternalId(String(req.params.external_order_id), 'partner-reservation-api');
    if (!cancelled) {
      return res.status(404).json({
        error: 'ORDER_NOT_FOUND',
        message: `Pesanan eksternal ${req.params.external_order_id} tidak ditemukan.`,
      });
    }
    return res.json({ order: cancelled });
  } catch (err) {
    return next(err);
  }
});

export default router;
