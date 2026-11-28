import { Router } from 'express';
import { RowDataPacket } from 'mysql2/promise';
import { executeSql, queryRows } from '../config/db';
import { authenticate, requireRoles, requireWritable } from '../middleware/auth.middleware';
import { updateSettingsSchema } from '../validators/schemas';

const router = Router();

router.use(authenticate);

router.get('/', async (_req, res, next) => {
  try {
    const rows = await queryRows<RowDataPacket>(`SELECT key_name, value_text, updated_at FROM kitchen_settings`);
    const settings: Record<string, string> = {};
    for (const r of rows) {
      settings[r.key_name] = r.value_text;
    }
    return res.json({ settings });
  } catch (err) {
    return next(err);
  }
});

router.patch(
  '/',
  requireWritable,
  requireRoles(['HEAD_CHEF', 'PURCHASING', 'OWNER_FINANCE']),
  async (req, res, next) => {
    try {
      const parsed = updateSettingsSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
      }
      for (const [key, val] of Object.entries(parsed.data)) {
        await executeSql(
          `INSERT INTO kitchen_settings (key_name, value_text)
           VALUES (?, ?)
           ON DUPLICATE KEY UPDATE value_text = VALUES(value_text)`,
          [key, String(val)]
        );
      }
      const rows = await queryRows<RowDataPacket>(`SELECT key_name, value_text FROM kitchen_settings`);
      const settings: Record<string, string> = {};
      for (const r of rows) settings[r.key_name] = r.value_text;
      return res.json({ settings });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
