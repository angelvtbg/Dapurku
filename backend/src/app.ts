import cors from 'cors';
import express, { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import analyticsRoutes from './api/analytics.routes';
import authRoutes from './api/auth.routes';
import integrationsRoutes from './api/integrations.routes';
import menusRoutes from './api/menus.routes';
import ordersRoutes from './api/orders.routes';
import replenishmentRoutes from './api/replenishment.routes';
import settingsRoutes from './api/settings.routes';
import stationsRoutes from './api/stations.routes';
import wasteRoutes from './api/waste.routes';
import { checkDbHealth } from './config/db';
import { realtimeService } from './services/realtime.service';
import { logger } from './utils/logger';

export function createApp() {
  const app = express();

  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use(
    cors({
      origin: true,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', async (_req, res) => {
    const dbOk = await checkDbHealth();
    res.status(dbOk ? 200 : 503).json({
      status: dbOk ? 'ok' : 'degraded',
      service: 'dapurku-backend',
      database: dbOk ? 'connected' : 'disconnected',
      realtime_clients: realtimeService.getClientCount(),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/integrations', integrationsRoutes);
  app.use('/api/orders', ordersRoutes);
  app.use('/api/menus', menusRoutes);
  app.use('/api/stations', stationsRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/settings', settingsRoutes);
  app.use('/api', wasteRoutes);
  app.use('/api', replenishmentRoutes);

  app.use((_req, res) => {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Endpoint tidak ditemukan.' });
  });

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    logger.error('Unhandled backend error', { message: err.message, stack: err.stack });
    res.status(500).json({
      error: 'INTERNAL_SERVER_ERROR',
      message: 'Terjadi kesalahan internal pada server Dapurku.',
    });
  });

  return app;
}
