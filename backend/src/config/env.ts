import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  timezone: process.env.TIMEZONE || 'Asia/Jakarta',
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'dapurku',
  },
  partnerApiUrl: process.env.PARTNER_API_URL || 'http://localhost:4001/api',
  partnerApiKey: process.env.PARTNER_API_KEY || 'dapurku-partner-key-2026',
  internalApiKey: process.env.INTERNAL_API_KEY || 'dapurku-internal-key-2026',
  kioskReadonlyToken: process.env.KIOSK_TV_READONLY_TOKEN || 'dapurku-tv-kiosk-readonly-2026',
  authSecret: process.env.AUTH_SECRET || 'dapurku-local-auth-secret-2026',
  purchasingAlertEmails: (process.env.PURCHASING_ALERT_EMAILS || 'purchasing@dapurku.local')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  purchasingAlertWhatsApp: (process.env.PURCHASING_ALERT_WHATSAPP || '6281200000000')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  bottleneckThresholdPct: Number(process.env.BOTTLENECK_THRESHOLD_PCT || 125),
  schedulerIntervalMs: Number(process.env.SCHEDULER_INTERVAL_MS || 15000),
};
