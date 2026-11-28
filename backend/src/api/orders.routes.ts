import { Router } from 'express';
import { authenticate, requireRoles, requireWritable } from '../middleware/auth.middleware';
import {
  createOrder,
  getOrderById,
  listOrders,
  pauseOrder,
  recalculateActiveSchedules,
  resumeOrder,
  updateOrderStatus,
} from '../services/order.service';
import {
  manualOrderSchema,
  pauseOrderSchema,
  updateOrderStatusSchema,
} from '../validators/schemas';

const router = Router();

router.use(authenticate);

router.get('/', async (req, res, next) => {
  try {
    const station = typeof req.query.station === 'string' ? req.query.station : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const includeHistory = req.query.include_history === 'true';
    const orders = await listOrders({ station, status, includeHistory });
    return res.json({ orders });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const order = await getOrderById(String(req.params.id));
    if (!order) {
      return res.status(404).json({ error: 'ORDER_NOT_FOUND', message: 'Pesanan tidak ditemukan.' });
    }
    return res.json({ order });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/',
  requireWritable,
  requireRoles(['KOKI', 'HEAD_CHEF']),
  async (req, res, next) => {
    try {
      const parsed = manualOrderSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
      }
      const result = await createOrder({
        ...parsed.data,
        created_by: req.user?.username || 'kitchen',
      });
      return res.status(201).json({ order: result.order });
    } catch (err: unknown) {
      if (err instanceof Error && err.message.startsWith('MENU_NOT_FOUND:')) {
        return res.status(400).json({
          error: 'MENU_NOT_FOUND',
          message: `Menu tidak ditemukan: ${err.message.split(':')[1]}`,
        });
      }
      return next(err);
    }
  }
);

router.patch(
  '/:id/status',
  requireWritable,
  requireRoles(['KOKI', 'HEAD_CHEF']),
  async (req, res, next) => {
    try {
      const parsed = updateOrderStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
      }
      const result = await updateOrderStatus(
        String(req.params.id),
        parsed.data.status,
        req.user?.username || 'kitchen'
      );
      if (!result) {
        return res.status(404).json({ error: 'ORDER_NOT_FOUND', message: 'Pesanan tidak ditemukan.' });
      }
      return res.json({
        order: result.order,
        stock_deduction: result.stock_deduction || null,
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/:id/pause',
  requireWritable,
  requireRoles(['KOKI', 'HEAD_CHEF']),
  async (req, res, next) => {
    try {
      const parsed = pauseOrderSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
      }
      const updated = await pauseOrder(
        String(req.params.id),
        parsed.data.pause_reason,
        req.user?.username || 'kitchen'
      );
      if (!updated) {
        return res.status(404).json({ error: 'ORDER_NOT_FOUND', message: 'Pesanan tidak ditemukan.' });
      }
      return res.json({ order: updated });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/:id/resume',
  requireWritable,
  requireRoles(['KOKI', 'HEAD_CHEF']),
  async (req, res, next) => {
    try {
      const updated = await resumeOrder(String(req.params.id), req.user?.username || 'kitchen');
      if (!updated) {
        return res.status(404).json({ error: 'ORDER_NOT_FOUND', message: 'Pesanan tidak ditemukan.' });
      }
      return res.json({ order: updated });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/recalculate',
  requireWritable,
  requireRoles(['KOKI', 'HEAD_CHEF']),
  async (_req, res, next) => {
    try {
      const updatedOrders = await recalculateActiveSchedules();
      return res.json({ updated_orders: updatedOrders });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
