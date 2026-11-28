import { Router } from 'express';
import { RowDataPacket } from 'mysql2/promise';
import { queryRows } from '../config/db';
import { env } from '../config/env';
import { authenticate } from '../middleware/auth.middleware';
import { UserRole } from '../types';
import { signToken, verifyPassword } from '../utils/auth';
import { loginSchema } from '../validators/schemas';

const router = Router();

router.post('/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() });
    }

    const { username, password } = parsed.data;
    const rows = await queryRows<RowDataPacket>(
      `SELECT id, username, password_hash, full_name, role, active
       FROM users WHERE username = ? LIMIT 1`,
      [username]
    );

    if (rows.length === 0 || !rows[0].active) {
      return res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'Username atau password salah.' });
    }

    const userRow = rows[0];
    if (!verifyPassword(password, userRow.password_hash)) {
      return res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'Username atau password salah.' });
    }

    const user = {
      id: userRow.id,
      username: userRow.username,
      full_name: userRow.full_name,
      role: userRow.role as UserRole,
      readOnly: false,
    };
    const token = signToken(user);

    return res.json({ token, user });
  } catch (err) {
    return next(err);
  }
});

// Quick TV Kiosk read-only session endpoint for smart TVs on local kitchen network
router.post('/kiosk-session', (req, res) => {
  const tokenInput =
    (req.body?.kiosk_token as string | undefined) ||
    (req.headers['x-kiosk-token'] as string | undefined);
  if (tokenInput !== env.kioskReadonlyToken) {
    return res.status(401).json({
      error: 'INVALID_KIOSK_TOKEN',
      message: 'Token perangkat TV Kiosk tidak valid.',
    });
  }
  return res.json({
    kiosk_token: env.kioskReadonlyToken,
    user: {
      id: 'device-tv-kiosk',
      username: 'tv-kiosk',
      full_name: 'TV Kitchen Display (Read-Only)',
      role: 'TV_KIOSK',
      readOnly: true,
    },
  });
});

router.get('/me', authenticate, (req, res) => {
  return res.json({ user: req.user });
});

export default router;
