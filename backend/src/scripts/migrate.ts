import fs from 'fs';
import mysql from 'mysql2/promise';
import path from 'path';
import { env } from '../config/env';

async function runMigration() {
  const schemaPath = path.resolve(__dirname, '../../../database/schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');

  const conn = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    multipleStatements: true,
  });

  try {
    await conn.query(sql);
    console.log('[migrate] Schema database dapurku berhasil diterapkan di XAMPP MySQL.');
  } finally {
    await conn.end();
  }
}

runMigration().catch((err) => {
  console.error('[migrate] Gagal menjalankan migrasi:', err);
  process.exit(1);
});
