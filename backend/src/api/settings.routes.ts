import { Router } from 'express';
import { executeSql } from '../config/db';
import { authenticate, requireRoles, requireWritable } from '../middleware/auth.middleware';
import { realtimeService } from '../services/realtime.service';
import { getSettingsMap, triggerSchedulerReload } from '../services/settings.service';
import { updateSettingsSchema } from '../validators/schemas';

const router = Router();

router.use(authenticate);

router.get('/', async (_req, res, next) => {
  try {
    const settings = await getSettingsMap();
    return res.json({ settings });
  } catch (err) {
    return next(err);
  }
});

router.patch(
  '/',
  requireWritable,
  requireRoles(['HEAD_CHEF', 'OWNER_FINANCE']),
  async (req, res, next) => {
    try {
      const parsed = updateSettingsSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
      }

      for (const [key, rawVal] of Object.entries(parsed.data)) {
        let valStr = String(rawVal);

        if (key === 'scheduler_interval_sec') {
          const sec = Math.max(5, Math.min(300, Math.round(Number(rawVal) || 15)));
          valStr = String(sec);
          triggerSchedulerReload(sec);
        }

        if (key === 'bottleneck_threshold_pct') {
          const pct = Math.max(100, Math.min(300, Math.round(Number(rawVal) || 125)));
          valStr = String(pct);
          await executeSql(`UPDATE kitchen_stations SET bottleneck_threshold_pct = ?`, [pct]);
        }

        await executeSql(
          `INSERT INTO kitchen_settings (key_name, value_text)
           VALUES (?, ?)
           ON DUPLICATE KEY UPDATE value_text = VALUES(value_text)`,
          [key, valStr]
        );
      }

      const settings = await getSettingsMap();
      realtimeService.broadcast('settings.updated', settings);
      return res.json({ settings });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
