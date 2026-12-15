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

    // Pastikan kolom deleted_at tersedia jika tabel menus sudah terlanjur dibuat sebelumnya
    const [cols] = await conn.query<mysql.RowDataPacket[]>(
      `SELECT COLUMN_NAME
       FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'menus' AND COLUMN_NAME = 'deleted_at'`,
      [env.db.database]
    );

    if (cols.length === 0) {
      await conn.query(
        `ALTER TABLE dapurku.menus ADD COLUMN deleted_at DATETIME NULL AFTER active`
      );
    }

    console.log('[migrate] Schema database dapurku berhasil diterapkan di XAMPP MySQL.');
  } finally {
    await conn.end();
  }
}

runMigration().catch((err) => {
  console.error('[migrate] Gagal menjalankan migrasi:', err);
  process.exit(1);
});