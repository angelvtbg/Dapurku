import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { AuthUser, UserRole } from '../types';
import { verifyToken } from '../utils/auth';

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function authenticate(req: Request, res: Response, next: NextFunction) {
  // 1. Check TV Kiosk read-only token (header or query for TV browser setups)
  const kioskHeader =
    (req.headers['x-kiosk-token'] as string | undefined) ||
    (typeof req.query.kiosk_token === 'string' ? req.query.kiosk_token : undefined);

  if (kioskHeader && kioskHeader === env.kioskReadonlyToken) {
    req.user = {
      id: 'device-tv-kiosk',
      username: 'tv-kiosk',
      full_name: 'TV Kitchen Display (Read-Only)',
      role: 'TV_KIOSK',
      readOnly: true,
    };
    return next();
  }

  // 2. Check Internal API Key (for local trusted kitchen tools/tests)
  const internalKey = req.headers['x-internal-key'] as string | undefined;
  if (internalKey && internalKey === env.internalApiKey) {
    req.user = {
      id: 'internal-device',
      username: 'kitchen-tablet',
      full_name: 'Perangkat Dapur Lokal',
      role: 'ADMIN',
      readOnly: false,
    };
    return next();
  }

  // 3. Check Bearer JWT token
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    const user = verifyToken(token);
    if (user) {
      req.user = user;
      return next();
    }
  }

  return res.status(401).json({
    error: 'UNAUTHORIZED',
    message: 'Autentikasi perangkat atau pengguna diperlukan untuk mengakses dapur lokal.',
  });
}

export function requireWritable(req: Request, res: Response, next: NextFunction) {
  if (!req.user) {
    return res.status(401).json({ error: 'UNAUTHORIZED', message: 'Belum terautentikasi.' });
  }
  if (req.user.readOnly || req.user.role === 'TV_KIOSK') {
    return res.status(403).json({
      error: 'FORBIDDEN_READONLY_KIOSK',
      message: 'Perangkat TV Kiosk bersifat read-only dan tidak dapat mengubah data.',
    });
  }
  return next();
}

export function requireRoles(allowed: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'UNAUTHORIZED', message: 'Belum terautentikasi.' });
    }
    if (req.user.role === 'ADMIN' || allowed.includes(req.user.role)) {
      return next();
    }
    return res.status(403).json({
      error: 'FORBIDDEN_ROLE',
      message: `Peran ${req.user.role} tidak memiliki izin untuk aksi ini.`,
    });
  };
}

export function authenticatePartnerApiKey(req: Request, res: Response, next: NextFunction) {
  const apiKey = req.headers['x-api-key'] as string | undefined;
  if (!apiKey || apiKey !== env.partnerApiKey) {
    return res.status(401).json({
      error: 'INVALID_API_KEY',
      message: 'Header X-API-Key tidak valid untuk integrasi sistem reservasi.',
    });
  }
  return next();
}
