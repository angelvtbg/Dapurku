import http from 'http';
import { createApp } from './app';
import { checkDbHealth } from './config/db';
import { env } from './config/env';
import { recalculateActiveSchedules } from './services/order.service';
import { realtimeService } from './services/realtime.service';
import { logger } from './utils/logger';

async function bootstrap() {
  const dbOk = await checkDbHealth();
  if (!dbOk) {
    logger.warn('Database not reachable on startup — make sure XAMPP MySQL is running!');
  }

  const app = createApp();
  const server = http.createServer(app);
  realtimeService.init(server);

  // Periodic scheduler tick (every 15s by default) to keep priorities & countdowns synchronized
  const interval = setInterval(async () => {
    try {
      await recalculateActiveSchedules();
    } catch (err) {
      logger.warn('Periodic scheduler tick error', {
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }, env.schedulerIntervalMs);

  server.listen(env.port, () => {
    logger.info(`Dapurku backend listening on http://localhost:${env.port}`, {
      wsUrl: `ws://localhost:${env.port}`,
      db: `${env.db.host}:${env.db.port}/${env.db.database}`,
    });
  });

  const shutdown = () => {
    clearInterval(interval);
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap();
