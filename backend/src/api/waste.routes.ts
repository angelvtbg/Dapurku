import { Router } from 'express';
import { authenticate, requireRoles, requireWritable } from '../middleware/auth.middleware';
import {
  getFoodWasteReport,
  listFoodWasteLogs,
  recordFoodWaste,
  recordMenuCookingWaste,
} from '../services/waste.service';
import { createMenuWasteSchema, createWasteLogSchema } from '../validators/schemas';

const router = Router();

router.use(authenticate);

router.get('/waste-logs', async (req, res, next) => {
  try {
    const days = req.query.days ? Number(req.query.days) : 30;
    const reason = typeof req.query.reason === 'string' ? req.query.reason : undefined;
    const logs = await listFoodWasteLogs({ days, reason });
    return res.json({ logs });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/waste-logs',
  requireWritable,
  requireRoles(['KOKI', 'HEAD_CHEF', 'PURCHASING', 'OWNER_FINANCE']),
  async (req, res, next) => {
    try {
      const parsed = createWasteLogSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
      }
      const result = await recordFoodWaste({
        ...parsed.data,
        recorded_by: req.user?.full_name || req.user?.username || 'staf-dapur',
      });
      return res.status(201).json(result);
    } catch (err: unknown) {
      if (err instanceof Error && err.message === 'INGREDIENT_NOT_FOUND') {
        return res
          .status(404)
          .json({ error: 'INGREDIENT_NOT_FOUND', message: 'Bahan baku tidak ditemukan.' });
      }
      return next(err);
    }
  }
);

router.post(
  '/waste-logs/by-menu',
  requireWritable,
  requireRoles(['KOKI', 'HEAD_CHEF', 'PURCHASING', 'OWNER_FINANCE']),
  async (req, res, next) => {
    try {
      const parsed = createMenuWasteSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
      }
      const result = await recordMenuCookingWaste({
        ...parsed.data,
        recorded_by: req.user?.full_name || req.user?.username || 'staf-dapur',
      });
      return res.status(201).json(result);
    } catch (err: unknown) {
      if (err instanceof Error && err.message === 'MENU_NOT_FOUND') {
        return res.status(404).json({ error: 'MENU_NOT_FOUND', message: 'Menu tidak ditemukan.' });
      }
      if (err instanceof Error && err.message === 'MENU_HAS_NO_INGREDIENTS') {
        return res.status(400).json({
          error: 'MENU_HAS_NO_INGREDIENTS',
          message: 'Menu ini belum memiliki daftar bahan baku resep.',
        });
      }
      return next(err);
    }
  }
);

router.get('/reports/food-waste', async (req, res, next) => {
  try {
    const days = req.query.days ? Math.max(1, Math.min(365, Number(req.query.days))) : 7;
    const report = await getFoodWasteReport(days);
    return res.json({ report });
  } catch (err) {
    return next(err);
  }
});

export default router;
