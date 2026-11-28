import { Router } from 'express';
import { authenticate, requireRoles, requireWritable } from '../middleware/auth.middleware';
import {
  listPurchasingNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/notification.service';
import {
  createIngredient,
  createSupplier,
  listIngredients,
  listPurchaseOrders,
  listStockMovements,
  listSuppliers,
  resendPurchasingNotification,
  updateIngredientStock,
  updatePurchaseOrderStatus,
} from '../services/replenishment.service';
import {
  createIngredientSchema,
  createSupplierSchema,
  updatePOStatusSchema,
  updateStockSchema,
} from '../validators/schemas';

const router = Router();

router.use(authenticate);

// Ingredients & stock
router.get('/ingredients', async (_req, res, next) => {
  try {
    const ingredients = await listIngredients();
    return res.json({ ingredients });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/ingredients',
  requireWritable,
  requireRoles(['PURCHASING', 'HEAD_CHEF']),
  async (req, res, next) => {
    try {
      const parsed = createIngredientSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
      }
      const result = await createIngredient(parsed.data);
      return res.status(201).json(result);
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/ingredients/:id/stock',
  requireWritable,
  requireRoles(['KOKI', 'HEAD_CHEF', 'PURCHASING']),
  async (req, res, next) => {
    try {
      const parsed = updateStockSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
      }
      const result = await updateIngredientStock(String(req.params.id), parsed.data);
      if (!result) {
        return res.status(404).json({ error: 'INGREDIENT_NOT_FOUND', message: 'Bahan baku tidak ditemukan.' });
      }
      return res.json(result);
    } catch (err) {
      return next(err);
    }
  }
);

// Reference Suppliers (for PO draft metadata only; notifications go strictly to purchasing staff)
router.get('/suppliers', async (_req, res, next) => {
  try {
    const suppliers = await listSuppliers();
    return res.json({ suppliers });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/suppliers',
  requireWritable,
  requireRoles(['PURCHASING']),
  async (req, res, next) => {
    try {
      const parsed = createSupplierSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
      }
      const supplier = await createSupplier(parsed.data);
      return res.status(201).json({ supplier });
    } catch (err) {
      return next(err);
    }
  }
);

// Purchase Order Drafts
router.get('/purchase-orders', async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const purchase_orders = await listPurchaseOrders(status);
    return res.json({ purchase_orders });
  } catch (err) {
    return next(err);
  }
});

router.patch(
  '/purchase-orders/:id/status',
  requireWritable,
  requireRoles(['PURCHASING', 'OWNER_FINANCE']),
  async (req, res, next) => {
    try {
      const parsed = updatePOStatusSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
      }
      const po = await updatePurchaseOrderStatus(String(req.params.id), parsed.data.status);
      if (!po) {
        return res.status(404).json({ error: 'PO_NOT_FOUND', message: 'Draf PO tidak ditemukan.' });
      }
      return res.json({ purchase_order: po });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/purchase-orders/:id/notify-purchasing',
  requireWritable,
  requireRoles(['PURCHASING', 'HEAD_CHEF']),
  async (req, res, next) => {
    try {
      const result = await resendPurchasingNotification(String(req.params.id));
      if (!result) {
        return res.status(404).json({ error: 'PO_NOT_FOUND', message: 'Draf PO tidak ditemukan.' });
      }
      return res.json(result);
    } catch (err) {
      return next(err);
    }
  }
);

// Stock Movements Audit Trail (Order Completed, Food Waste, PO Received, Manual)
router.get('/stock-movements', async (req, res, next) => {
  try {
    const limit = req.query.limit ? Number(req.query.limit) : 40;
    const movements = await listStockMovements(limit);
    return res.json({ movements });
  } catch (err) {
    return next(err);
  }
});

// Purchasing Internal Notifications
router.get('/purchasing-notifications', async (req, res, next) => {
  try {
    const limit = req.query.limit ? Number(req.query.limit) : 30;
    const notifications = await listPurchasingNotifications(limit);
    return res.json({ notifications });
  } catch (err) {
    return next(err);
  }
});

router.patch(
  '/purchasing-notifications/:id/read',
  requireWritable,
  async (req, res, next) => {
    try {
      await markNotificationRead(String(req.params.id));
      return res.json({ ok: true });
    } catch (err) {
      return next(err);
    }
  }
);

router.post('/purchasing-notifications/read-all', requireWritable, async (_req, res, next) => {
  try {
    await markAllNotificationsRead();
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

export default router;
