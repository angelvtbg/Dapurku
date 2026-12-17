import http from 'http';
import { createApp } from './app';
import { checkDbHealth } from './config/db';
import { env } from './config/env';
import { recalculateActiveSchedules } from './services/order.service';
import { realtimeService } from './services/realtime.service';
import { getSchedulerIntervalMs, registerSchedulerReloadHook } from './services/settings.service';
import { logger } from './utils/logger';

async function bootstrap() {
  const dbOk = await checkDbHealth();
  if (!dbOk) {
    logger.warn('Database not reachable on startup — make sure XAMPP MySQL is running!');
  } else {
    try {
      const { sweepExpiredIngredients } = await import('./services/waste.service');
      const swept = await sweepExpiredIngredients();
      if (swept > 0) {
        logger.info(`Auto-swept ${swept} expired ingredient(s) into food_waste_logs on startup`);
      }
    } catch (err) {
      logger.warn('Startup expiry sweep failed', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const app = createApp();
  const server = http.createServer(app);
  realtimeService.init(server);

  let intervalHandle: ReturnType<typeof setInterval> | null = null;

  const startScheduler = (intervalMs: number) => {
    if (intervalHandle) clearInterval(intervalHandle);
    intervalHandle = setInterval(async () => {
      try {
        await recalculateActiveSchedules();
        const { sweepExpiredIngredients } = await import('./services/waste.service');
        await sweepExpiredIngredients();
      } catch (err) {
        logger.warn('Periodic scheduler tick error', {
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }, intervalMs);
    logger.info(`Scheduler interval active: ${Math.round(intervalMs / 1000)}s`);
  };

  registerSchedulerReloadHook(startScheduler);

  const initialMs = dbOk ? await getSchedulerIntervalMs().catch(() => env.schedulerIntervalMs) : env.schedulerIntervalMs;
  startScheduler(initialMs);

  server.listen(env.port, () => {
    logger.info(`Dapurku backend listening on http://localhost:${env.port}`, {
      wsUrl: `ws://localhost:${env.port}`,
      db: `${env.db.host}:${env.db.port}/${env.db.database}`,
    });
  });

  const shutdown = () => {
    if (intervalHandle) clearInterval(intervalHandle);
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap();
