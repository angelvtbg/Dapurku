import { v4 as uuidv4 } from 'uuid';
import { executeSql, pool, toMysqlDate, toMysqlDateTime } from '../config/db';
import { hashPassword } from '../utils/auth';

function addMinutes(base: Date, mins: number): Date {
  return new Date(base.getTime() + mins * 60_000);
}

function addDays(base: Date, days: number): Date {
  return new Date(base.getTime() + days * 24 * 60 * 60_000);
}

async function seed() {
  console.log('[seed] Memulai pengisian data awal Dapurku (termasuk resep bahan tiap menu)...');

  await executeSql('SET FOREIGN_KEY_CHECKS = 0');
  const tables = [
    'stock_movements',
    'purchasing_notifications',
    'purchase_order_drafts',
    'food_waste_logs',
    'station_prep_metrics',
    'status_logs',
    'order_items',
    'orders',
    'menu_ingredients',
    'menus',
    'ingredients',
    'suppliers',
    'kitchen_stations',
    'users',
    'kitchen_settings',
  ];
  for (const t of tables) {
    await executeSql(`TRUNCATE TABLE ${t}`);
  }
  await executeSql('SET FOREIGN_KEY_CHECKS = 1');

  // 1. Users (RBAC demo accounts; password: dapurku123)
  const demoPass = hashPassword('dapurku123');
  const users = [
    ['usr-koki', 'koki', 'Raka Pratama (Koki)', 'KOKI', 'koki@dapurku.local', '6281210000001'],
    ['usr-chef', 'chef', 'Chef Dimas (Head Chef)', 'HEAD_CHEF', 'chef@dapurku.local', '6281210000002'],
    ['usr-purchasing', 'purchasing', 'Sinta Dewi (Staf Purchasing)', 'PURCHASING', 'purchasing@dapurku.local', '6281210000003'],
    ['usr-owner', 'owner', 'Angelina (Owner & Finance)', 'OWNER_FINANCE', 'owner@dapurku.local', '6281210000004'],
    ['usr-admin', 'admin', 'Admin Dapurku', 'ADMIN', 'admin@dapurku.local', '6281210000005'],
  ];
  for (const [id, username, fullName, role, email, wa] of users) {
    await executeSql(
      `INSERT INTO users (id, username, password_hash, full_name, role, email, whatsapp_number, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)`,
      [id, username, demoPass, fullName, role, email, wa]
    );
  }

  // 2. Kitchen Stations
  const stations = [
    ['st-grill', 'GRILL', 'Stasiun Grill', 12, 125],
    ['st-wok', 'WOK', 'Stasiun Wok & Tumis', 8, 125],
    ['st-fryer', 'FRYER', 'Stasiun Goreng & Appetizer', 7, 125],
    ['st-bar', 'BAR', 'Stasiun Minuman & Cold Bar', 4, 125],
  ];
  for (const [id, code, name, target, threshold] of stations) {
    await executeSql(
      `INSERT INTO kitchen_stations (id, code, name, target_prep_minutes, bottleneck_threshold_pct, active)
       VALUES (?, ?, ?, ?, ?, 1)`,
      [id, code, name, target, threshold]
    );
  }

  // 3. Reference Suppliers (metadata for PO drafts only)
  const suppliers = [
    ['sup-segar', 'PT Segar Nusantara', '021-5551001 / sales@segarnusantara.id', 1],
    ['sup-laut', 'CV Laut Prima', '021-5552002 / order@lautprima.id', 1],
    ['sup-bahan', 'UD Bahan Dapur Jaya', '021-5553003 / cs@bahandapurjaya.id', 2],
  ];
  for (const [id, name, contact, lead] of suppliers) {
    await executeSql(
      `INSERT INTO suppliers (id, name, contact_info, lead_time_days) VALUES (?, ?, ?, ?)`,
      [id, name, contact, lead]
    );
  }

  // 4. Ingredients (complete pantry synced with all 10 menus)
  const now = new Date();
  const ingredients: [string, string, string, number, number, number, number, string, string][] = [
    ['ing-ayam', 'Ayam Fillet', 'kg', 48000, 2.0, 5.0, 15.0, toMysqlDate(addDays(now, 2)), 'sup-segar'],
    ['ing-tenderloin', 'Daging Tenderloin Sapi', 'kg', 165000, 6.5, 4.0, 10.0, toMysqlDate(addDays(now, 4)), 'sup-segar'],
    ['ing-salmon', 'Fillet Salmon Norwegia', 'kg', 235000, 3.2, 3.0, 6.0, toMysqlDate(addDays(now, 1)), 'sup-laut'],
    ['ing-cumi', 'Cumi Segar', 'kg', 92000, 4.5, 3.0, 8.0, toMysqlDate(addDays(now, 3)), 'sup-laut'],
    ['ing-bakso', 'Bakso Sapi', 'pcs', 2500, 60.0, 25.0, 100.0, toMysqlDate(addDays(now, 5)), 'sup-segar'],
    ['ing-telur', 'Telur Ayam', 'pcs', 2200, 50.0, 20.0, 90.0, toMysqlDate(addDays(now, 10)), 'sup-segar'],
    ['ing-cabe', 'Cabe Rawit Merah', 'kg', 55000, 1.5, 0.8, 3.0, toMysqlDate(addDays(now, 3)), 'sup-segar'],
    ['ing-kecap', 'Kecap Manis', 'liter', 28000, 4.0, 2.0, 6.0, toMysqlDate(addDays(now, 120)), 'sup-bahan'],
    ['ing-mie', 'Mie Telur Basah', 'kg', 24000, 5.0, 2.5, 10.0, toMysqlDate(addDays(now, 3)), 'sup-bahan'],
    ['ing-kentang', 'Kentang Beku Shoestring', 'kg', 34000, 8.0, 4.0, 15.0, toMysqlDate(addDays(now, 60)), 'sup-bahan'],
    ['ing-keju', 'Keju Parmesan Bubuk', 'kg', 145000, 1.2, 0.5, 2.0, toMysqlDate(addDays(now, 45)), 'sup-bahan'],
    ['ing-susu', 'Susu UHT Full Cream', 'liter', 19500, 3.0, 6.0, 24.0, toMysqlDate(addDays(now, 14)), 'sup-bahan'],
    ['ing-kopi', 'Biji Kopi Espresso', 'kg', 180000, 3.5, 1.5, 5.0, toMysqlDate(addDays(now, 90)), 'sup-bahan'],
    ['ing-gula-aren', 'Sirup Gula Aren', 'liter', 42000, 3.0, 1.5, 5.0, toMysqlDate(addDays(now, 60)), 'sup-bahan'],
    ['ing-teh', 'Daun Teh & Sirup Lychee', 'liter', 35000, 5.0, 2.0, 8.0, toMysqlDate(addDays(now, 30)), 'sup-bahan'],
    ['ing-selada', 'Selada Romaine', 'kg', 32000, 2.5, 2.0, 6.0, toMysqlDate(addDays(now, 1)), 'sup-segar'],
    ['ing-beras', 'Beras Pandan Wangi', 'kg', 16000, 25.0, 10.0, 40.0, toMysqlDate(addDays(now, 90)), 'sup-bahan'],
    ['ing-minyak', 'Minyak Goreng Premium', 'liter', 21000, 18.0, 10.0, 30.0, toMysqlDate(addDays(now, 120)), 'sup-bahan'],
  ];
  for (const [id, name, unit, cost, stock, rop, reorderQty, expiry, supId] of ingredients) {
    await executeSql(
      `INSERT INTO ingredients
        (id, name, unit, unit_cost, current_stock, reorder_point, default_reorder_qty, nearest_expiry_date, default_supplier_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, name, unit, cost, stock, rop, reorderQty, expiry, supId]
    );
  }

  // 5. Menus
  const menus = [
    ['mn-tenderloin', 'tenderloin-steak', 'Tenderloin Steak', 'st-grill', 14, 3],
    ['mn-salmon', 'salmon-grill', 'Salmon Grill Herb', 'st-grill', 12, 2],
    ['mn-ayam-bakar', 'ayam-bakar', 'Ayam Bakar Madu', 'st-grill', 11, 2],
    ['mn-nasgor', 'nasi-goreng', 'Nasi Goreng Spesial', 'st-wok', 8, 2],
    ['mn-miegor', 'mie-goreng', 'Mie Goreng Jawa', 'st-wok', 7, 2],
    ['mn-sapi-lada', 'sapi-lada-hitam', 'Sapi Lada Hitam', 'st-wok', 9, 2],
    ['mn-kentang', 'kentang-goreng', 'Truffle French Fries', 'st-fryer', 6, 1],
    ['mn-calamari', 'calamari-ring', 'Crispy Calamari', 'st-fryer', 7, 2],
    ['mn-esteh', 'es-teh', 'Es Teh Lychee', 'st-bar', 3, 1],
    ['mn-kopi', 'kopi-susu', 'Es Kopi Susu Aren', 'st-bar', 4, 1],
  ];
  for (const [id, code, name, stationId, dur, buf] of menus) {
    await executeSql(
      `INSERT INTO menus (id, code, name, station_id, standard_duration_minutes, prep_buffer_minutes, active)
       VALUES (?, ?, ?, ?, ?, ?, 1)`,
      [id, code, name, stationId, dur, buf]
    );
  }

  // 6. Menu Ingredients / Recipes (complete with units & removable options for order checklists!)
  // [menu_id, ingredient_id, quantity_per_portion, unit, is_removable]
  const recipes: [string, string, number, string, number][] = [
    // Nasi Goreng Spesial (contoh klasik: bisa centang Tanpa Bakso Sapi, Tanpa Cabe Rawit, Tanpa Telur, dll.)
    ['mn-nasgor', 'ing-beras', 180, 'gram', 0],
    ['mn-nasgor', 'ing-bakso', 3, 'pcs', 1],
    ['mn-nasgor', 'ing-telur', 1, 'pcs', 1],
    ['mn-nasgor', 'ing-ayam', 60, 'gram', 1],
    ['mn-nasgor', 'ing-cabe', 15, 'gram', 1],
    ['mn-nasgor', 'ing-kecap', 20, 'ml', 1],
    ['mn-nasgor', 'ing-minyak', 25, 'ml', 0],

    // Mie Goreng Jawa
    ['mn-miegor', 'ing-mie', 160, 'gram', 0],
    ['mn-miegor', 'ing-bakso', 2, 'pcs', 1],
    ['mn-miegor', 'ing-telur', 1, 'pcs', 1],
    ['mn-miegor', 'ing-ayam', 50, 'gram', 1],
    ['mn-miegor', 'ing-cabe', 15, 'gram', 1],
    ['mn-miegor', 'ing-kecap', 20, 'ml', 1],
    ['mn-miegor', 'ing-selada', 30, 'gram', 1],

    // Tenderloin Steak
    ['mn-tenderloin', 'ing-tenderloin', 220, 'gram', 0],
    ['mn-tenderloin', 'ing-kentang', 120, 'gram', 1],
    ['mn-tenderloin', 'ing-selada', 50, 'gram', 1],
    ['mn-tenderloin', 'ing-minyak', 20, 'ml', 0],

    // Salmon Grill Herb
    ['mn-salmon', 'ing-salmon', 200, 'gram', 0],
    ['mn-salmon', 'ing-selada', 60, 'gram', 1],
    ['mn-salmon', 'ing-kentang', 100, 'gram', 1],
    ['mn-salmon', 'ing-minyak', 15, 'ml', 0],

    // Ayam Bakar Madu
    ['mn-ayam-bakar', 'ing-ayam', 220, 'gram', 0],
    ['mn-ayam-bakar', 'ing-kecap', 25, 'ml', 1],
    ['mn-ayam-bakar', 'ing-cabe', 20, 'gram', 1],
    ['mn-ayam-bakar', 'ing-selada', 40, 'gram', 1],

    // Sapi Lada Hitam
    ['mn-sapi-lada', 'ing-tenderloin', 160, 'gram', 0],
    ['mn-sapi-lada', 'ing-beras', 160, 'gram', 1],
    ['mn-sapi-lada', 'ing-cabe', 15, 'gram', 1],
    ['mn-sapi-lada', 'ing-kecap', 20, 'ml', 1],
    ['mn-sapi-lada', 'ing-minyak', 25, 'ml', 0],

    // Truffle French Fries
    ['mn-kentang', 'ing-kentang', 200, 'gram', 0],
    ['mn-kentang', 'ing-keju', 15, 'gram', 1],
    ['mn-kentang', 'ing-minyak', 50, 'ml', 0],

    // Crispy Calamari
    ['mn-calamari', 'ing-cumi', 180, 'gram', 0],
    ['mn-calamari', 'ing-selada', 30, 'gram', 1],
    ['mn-calamari', 'ing-minyak', 60, 'ml', 0],

    // Es Teh Lychee
    ['mn-esteh', 'ing-teh', 250, 'ml', 0],

    // Es Kopi Susu Aren
    ['mn-kopi', 'ing-kopi', 18, 'gram', 0],
    ['mn-kopi', 'ing-susu', 150, 'ml', 1],
    ['mn-kopi', 'ing-gula-aren', 30, 'ml', 1],
  ];
  for (const [menuId, ingId, qty, unit, removable] of recipes) {
    await executeSql(
      `INSERT INTO menu_ingredients (id, menu_id, ingredient_id, quantity_per_portion, unit, is_removable)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [uuidv4(), menuId, ingId, qty, unit, removable]
    );
  }

  // 7. Food Waste Logs (past 6 days for realistic Owner & Finance report)
  const wasteSeeds: [string, string | null, number, string, string, number, string, Date, string][] = [
    ['ing-salmon', 'mn-salmon', 0.8, 'kg', 'EXPIRED', 235000, 'Chef Dimas', addDays(now, -1), 'Sisa fillet melewati batas simpan 48 jam'],
    ['ing-selada', null, 1.5, 'kg', 'SPOILED', 32000, 'Raka Pratama (Koki)', addDays(now, -1), 'Layu di chiller bawah'],
    ['ing-tenderloin', 'mn-tenderloin', 0.6, 'kg', 'COOKING_FAILED', 165000, 'Raka Pratama (Koki)', addDays(now, -2), 'Overcooked saat jam sibuk makan malam'],
    ['ing-ayam', null, 1.2, 'kg', 'EXPIRED', 48000, 'Sinta Dewi (Staf Purchasing)', addDays(now, -3), 'Batch lama tidak terpakai pada akhir pekan'],
    ['ing-cumi', 'mn-calamari', 0.9, 'kg', 'SPOILED', 92000, 'Chef Dimas', addDays(now, -4), 'Aroma kurang segar saat inspeksi pagi'],
    ['ing-susu', 'mn-kopi', 2.0, 'liter', 'EXPIRED', 19500, 'Raka Pratama (Koki)', addDays(now, -5), 'Kemasan terbuka melewati 3 hari'],
  ];
  for (const [ingId, menuId, qty, unit, reason, cost, who, dt, notes] of wasteSeeds) {
    const wasteId = uuidv4();
    await executeSql(
      `INSERT INTO food_waste_logs
        (id, ingredient_id, menu_id, quantity_wasted, unit, reason, unit_cost_snapshot, estimated_loss_amount, recorded_by, recorded_at, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        wasteId,
        ingId,
        menuId,
        qty,
        unit,
        reason,
        cost,
        Number((qty * cost).toFixed(2)),
        who,
        toMysqlDateTime(dt),
        notes,
      ]
    );
    await executeSql(
      `INSERT INTO stock_movements (id, ingredient_id, change_amount, unit, movement_type, reference_id, notes, created_at)
       VALUES (?, ?, ?, ?, 'FOOD_WASTE', ?, ?, ?)`,
      [uuidv4(), ingId, -qty, unit, wasteId, `Food waste (${reason}): ${notes}`, toMysqlDateTime(dt)]
    );
  }

  // 8. Auto-Replenishment PO Drafts & Internal Purchasing Notifications (strictly to purchasing staff!)
  const todayStr = toMysqlDate(now);
  const compactDate = todayStr.replace(/-/g, '');
  const po1Id = 'po-draft-ayam';
  const po2Id = 'po-draft-susu';

  await executeSql(
    `INSERT INTO purchase_order_drafts
      (id, po_number, supplier_id, trigger_type, status, items_json, total_estimated_cost,
       notified_to_role, notification_channel, notification_status, idempotency_key, notified_at)
     VALUES (?, ?, 'sup-segar', 'AUTO_REORDER', 'DRAFT', ?, ?, 'PURCHASING', 'IN_APP', 'DELIVERED', ?, ?)`,
    [
      po1Id,
      `PO-${compactDate}-001`,
      JSON.stringify([
        {
          ingredient_id: 'ing-ayam',
          ingredient_name: 'Ayam Fillet',
          current_stock: 2.0,
          reorder_point: 5.0,
          qty: 15.0,
          unit: 'kg',
          unit_cost: 48000,
          estimated_subtotal: 720000,
        },
      ]),
      720000,
      `AUTO-ROP-ing-ayam-${todayStr}`,
      toMysqlDateTime(addMinutes(now, -25)),
    ]
  );

  await executeSql(
    `INSERT INTO purchase_order_drafts
      (id, po_number, supplier_id, trigger_type, status, items_json, total_estimated_cost,
       notified_to_role, notification_channel, notification_status, idempotency_key, notified_at)
     VALUES (?, ?, 'sup-bahan', 'AUTO_REORDER', 'REVIEWED', ?, ?, 'PURCHASING', 'IN_APP', 'DELIVERED', ?, ?)`,
    [
      po2Id,
      `PO-${compactDate}-002`,
      JSON.stringify([
        {
          ingredient_id: 'ing-susu',
          ingredient_name: 'Susu UHT Full Cream',
          current_stock: 3.0,
          reorder_point: 6.0,
          qty: 24.0,
          unit: 'liter',
          unit_cost: 19500,
          estimated_subtotal: 468000,
        },
      ]),
      468000,
      `AUTO-ROP-ing-susu-${todayStr}`,
      toMysqlDateTime(addMinutes(now, -60)),
    ]
  );

  await executeSql(
    `INSERT INTO purchasing_notifications
      (id, po_draft_id, ingredient_id, title, message, channel, recipient, delivery_status, is_read, created_at)
     VALUES
      (?, ?, 'ing-ayam', 'Stok Kritis: Ayam Fillet (2 kg)', 'Stok Ayam Fillet di bawah reorder point (2 <= 5 kg). Draf PO-${compactDate}-001 (15 kg, ref. PT Segar Nusantara) menunggu tinjauan staf purchasing.', 'IN_APP', 'Staf Purchasing (Dashboard Internal)', 'DELIVERED', 0, ?),
      (?, ?, 'ing-ayam', 'Stok Kritis: Ayam Fillet (2 kg)', 'Salinan notifikasi internal ke staf purchasing untuk draf PO-${compactDate}-001.', 'WHATSAPP', '6281200000000 (Staf Purchasing)', 'LOGGED_MOCK', 0, ?),
      (?, ?, 'ing-susu', 'Stok Kritis: Susu UHT Full Cream (3 liter)', 'Stok Susu UHT di bawah reorder point (3 <= 6 liter). Draf PO-${compactDate}-002 (24 liter, ref. UD Bahan Dapur Jaya) telah dibuat untuk staf purchasing.', 'IN_APP', 'Staf Purchasing (Dashboard Internal)', 'DELIVERED', 1, ?)`,
    [
      uuidv4(),
      po1Id,
      toMysqlDateTime(addMinutes(now, -25)),
      uuidv4(),
      po1Id,
      toMysqlDateTime(addMinutes(now, -25)),
      uuidv4(),
      po2Id,
      toMysqlDateTime(addMinutes(now, -60)),
    ]
  );

  // 9. Live Active & Historical Orders (using checklist ingredient exclusions!)
  const seedOrders: {
    id: string;
    ext: string | null;
    label: string;
    arrivalOffsetMin: number;
    startOffsetMin: number;
    status: 'QUEUE' | 'COOKING' | 'READY' | 'PAUSED' | 'COMPLETED';
    source: 'RESERVATION' | 'WALK_IN' | 'MANUAL';
    startedOffsetMin?: number;
    readyOffsetMin?: number;
    completedOffsetMin?: number;
    pauseReason?: string;
    items: {
      menuId: string;
      stationId: string;
      qty: number;
      notes: string;
      excludedIds?: string[];
    }[];
  }[] = [
    {
      id: 'ord-queue-late',
      ext: 'RES-2026-101',
      label: 'Meja 4',
      arrivalOffsetMin: 13,
      startOffsetMin: -4,
      status: 'QUEUE',
      source: 'RESERVATION',
      items: [
        { menuId: 'mn-tenderloin', stationId: 'st-grill', qty: 2, notes: 'Tanpa Selada Romaine', excludedIds: ['ing-selada'] },
        { menuId: 'mn-esteh', stationId: 'st-bar', qty: 2, notes: '' },
      ],
    },
    {
      id: 'ord-queue-near',
      ext: 'RES-2026-102',
      label: 'Meja 9',
      arrivalOffsetMin: 11,
      startOffsetMin: 2,
      status: 'QUEUE',
      source: 'RESERVATION',
      items: [
        { menuId: 'mn-miegor', stationId: 'st-wok', qty: 3, notes: 'Tanpa Bakso Sapi, Tanpa Cabe Rawit Merah', excludedIds: ['ing-bakso', 'ing-cabe'] },
        { menuId: 'mn-kentang', stationId: 'st-fryer', qty: 1, notes: 'Tanpa Keju Parmesan Bubuk', excludedIds: ['ing-keju'] },
      ],
    },
    {
      id: 'ord-queue-walkin',
      ext: null,
      label: 'Walk-In #14',
      arrivalOffsetMin: 12,
      startOffsetMin: 1,
      status: 'QUEUE',
      source: 'WALK_IN',
      items: [
        { menuId: 'mn-sapi-lada', stationId: 'st-wok', qty: 1, notes: 'Tanpa Cabe Rawit Merah', excludedIds: ['ing-cabe'] },
        { menuId: 'mn-kopi', stationId: 'st-bar', qty: 2, notes: 'Tanpa Sirup Gula Aren', excludedIds: ['ing-gula-aren'] },
      ],
    },
    {
      id: 'ord-queue-later',
      ext: 'RES-2026-103',
      label: 'Meja 12',
      arrivalOffsetMin: 24,
      startOffsetMin: 10,
      status: 'QUEUE',
      source: 'RESERVATION',
      items: [
        { menuId: 'mn-salmon', stationId: 'st-grill', qty: 2, notes: '' },
        { menuId: 'mn-calamari', stationId: 'st-fryer', qty: 1, notes: '' },
      ],
    },
    {
      id: 'ord-cooking-1',
      ext: 'RES-2026-098',
      label: 'Meja 7',
      arrivalOffsetMin: 4,
      startOffsetMin: -6,
      startedOffsetMin: -5,
      status: 'COOKING',
      source: 'RESERVATION',
      items: [
        { menuId: 'mn-nasgor', stationId: 'st-wok', qty: 2, notes: 'Tanpa Bakso Sapi, Tanpa Cabe Rawit Merah', excludedIds: ['ing-bakso', 'ing-cabe'] },
        { menuId: 'mn-esteh', stationId: 'st-bar', qty: 2, notes: '' },
      ],
    },
    {
      id: 'ord-cooking-2',
      ext: 'RES-2026-099',
      label: 'Meja 11',
      arrivalOffsetMin: 7,
      startOffsetMin: -7,
      startedOffsetMin: -6,
      status: 'COOKING',
      source: 'RESERVATION',
      items: [
        { menuId: 'mn-salmon', stationId: 'st-grill', qty: 1, notes: '' },
        { menuId: 'mn-ayam-bakar', stationId: 'st-grill', qty: 1, notes: 'Tanpa Cabe Rawit Merah', excludedIds: ['ing-cabe'] },
      ],
    },
    {
      id: 'ord-ready-1',
      ext: 'RES-2026-095',
      label: 'Meja 2',
      arrivalOffsetMin: 1,
      startOffsetMin: -12,
      startedOffsetMin: -12,
      readyOffsetMin: -1,
      status: 'READY',
      source: 'RESERVATION',
      items: [
        { menuId: 'mn-nasgor', stationId: 'st-wok', qty: 2, notes: 'Tanpa Bakso Sapi', excludedIds: ['ing-bakso'] },
        { menuId: 'mn-esteh', stationId: 'st-bar', qty: 2, notes: '' },
      ],
    },
    {
      id: 'ord-ready-2',
      ext: null,
      label: 'Pesanan #108',
      arrivalOffsetMin: 0,
      startOffsetMin: -9,
      startedOffsetMin: -8,
      readyOffsetMin: -2,
      status: 'READY',
      source: 'WALK_IN',
      items: [
        { menuId: 'mn-kentang', stationId: 'st-fryer', qty: 2, notes: '' },
        { menuId: 'mn-kopi', stationId: 'st-bar', qty: 1, notes: '' },
      ],
    },
    {
      id: 'ord-paused-1',
      ext: 'RES-2026-104',
      label: 'Meja 6',
      arrivalOffsetMin: 18,
      startOffsetMin: 5,
      status: 'PAUSED',
      source: 'RESERVATION',
      pauseReason: 'Tamu konfirmasi mundur 15 menit karena macet',
      items: [{ menuId: 'mn-tenderloin', stationId: 'st-grill', qty: 1, notes: '' }],
    },
    {
      id: 'ord-done-1',
      ext: 'RES-2026-090',
      label: 'Meja 1',
      arrivalOffsetMin: -35,
      startOffsetMin: -48,
      startedOffsetMin: -47,
      readyOffsetMin: -34,
      completedOffsetMin: -33,
      status: 'COMPLETED',
      source: 'RESERVATION',
      items: [{ menuId: 'mn-nasgor', stationId: 'st-wok', qty: 2, notes: 'Tanpa Cabe Rawit Merah', excludedIds: ['ing-cabe'] }],
    },
    {
      id: 'ord-done-2',
      ext: 'RES-2026-091',
      label: 'Meja 3',
      arrivalOffsetMin: -22,
      startOffsetMin: -38,
      startedOffsetMin: -37,
      readyOffsetMin: -20,
      completedOffsetMin: -19,
      status: 'COMPLETED',
      source: 'RESERVATION',
      items: [{ menuId: 'mn-tenderloin', stationId: 'st-grill', qty: 2, notes: '' }],
    },
  ];

  for (const o of seedOrders) {
    const isCompleted = o.status === 'COMPLETED';
    await executeSql(
      `INSERT INTO orders
        (id, external_order_id, customer_label, arrival_estimate, status, start_at,
         started_cooking_at, ready_at, completed_at, stock_deducted, stock_deducted_at,
         pause_reason, paused_from_status, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        o.id,
        o.ext,
        o.label,
        toMysqlDateTime(addMinutes(now, o.arrivalOffsetMin)),
        o.status,
        toMysqlDateTime(addMinutes(now, o.startOffsetMin)),
        o.startedOffsetMin !== undefined ? toMysqlDateTime(addMinutes(now, o.startedOffsetMin)) : null,
        o.readyOffsetMin !== undefined ? toMysqlDateTime(addMinutes(now, o.readyOffsetMin)) : null,
        o.completedOffsetMin !== undefined ? toMysqlDateTime(addMinutes(now, o.completedOffsetMin)) : null,
        isCompleted ? 1 : 0,
        isCompleted && o.completedOffsetMin !== undefined
          ? toMysqlDateTime(addMinutes(now, o.completedOffsetMin))
          : null,
        o.pauseReason || null,
        o.status === 'PAUSED' ? 'QUEUE' : null,
        o.source,
      ]
    );

    for (const item of o.items) {
      await executeSql(
        `INSERT INTO order_items (id, order_id, menu_id, station_id, quantity, notes, excluded_ingredient_ids)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          uuidv4(),
          o.id,
          item.menuId,
          item.stationId,
          item.qty,
          item.notes,
          JSON.stringify(item.excludedIds || []),
        ]
      );
    }

    await executeSql(
      `INSERT INTO status_logs (id, order_id, station_id, from_status, to_status, duration_seconds, changed_by)
       VALUES (?, ?, ?, NULL, ?, ?, 'seed')`,
      [uuidv4(), o.id, o.items[0].stationId, o.status, isCompleted ? 780 : 0]
    );
  }

  // Sample stock movements for completed seeded orders
  await executeSql(
    `INSERT INTO stock_movements (id, ingredient_id, change_amount, unit, movement_type, reference_id, notes, created_at)
     VALUES
      (?, 'ing-beras', -0.360, 'kg', 'ORDER_COMPLETED', 'ord-done-1', 'Pengurangan otomatis pesanan selesai Meja 1 (2x Nasi Goreng Spesial)', ?),
      (?, 'ing-bakso', -6.000, 'pcs', 'ORDER_COMPLETED', 'ord-done-1', 'Pengurangan otomatis pesanan selesai Meja 1 (2x Nasi Goreng Spesial)', ?),
      (?, 'ing-tenderloin', -0.440, 'kg', 'ORDER_COMPLETED', 'ord-done-2', 'Pengurangan otomatis pesanan selesai Meja 3 (2x Tenderloin Steak)', ?)`,
    [
      uuidv4(),
      toMysqlDateTime(addMinutes(now, -33)),
      uuidv4(),
      toMysqlDateTime(addMinutes(now, -33)),
      uuidv4(),
      toMysqlDateTime(addMinutes(now, -19)),
    ]
  );

  // 10. Hourly Station Prep Metrics (highlights realistic Grill lunch/dinner bottlenecks!)
  const metricsSeed: [string, string, number, number, number, number, number][] = [
    ['st-grill', todayStr, 11, 8, 720, 840, 0],
    ['st-grill', todayStr, 12, 16, 1140, 1380, 1],
    ['st-grill', todayStr, 13, 14, 1020, 1200, 1],
    ['st-grill', todayStr, 14, 6, 750, 860, 0],
    ['st-grill', todayStr, 18, 15, 1080, 1290, 1],
    ['st-grill', todayStr, 19, 18, 1200, 1440, 1],
    ['st-wok', todayStr, 11, 10, 450, 540, 0],
    ['st-wok', todayStr, 12, 22, 660, 780, 1],
    ['st-wok', todayStr, 13, 18, 540, 650, 0],
    ['st-wok', todayStr, 14, 9, 460, 520, 0],
    ['st-wok', todayStr, 18, 17, 560, 680, 0],
    ['st-wok', todayStr, 19, 20, 630, 750, 1],
    ['st-fryer', todayStr, 11, 7, 360, 420, 0],
    ['st-fryer', todayStr, 12, 15, 450, 520, 0],
    ['st-fryer', todayStr, 13, 11, 410, 480, 0],
    ['st-fryer', todayStr, 18, 13, 440, 510, 0],
    ['st-fryer', todayStr, 19, 14, 480, 560, 0],
    ['st-bar', todayStr, 11, 14, 190, 240, 0],
    ['st-bar', todayStr, 12, 28, 260, 320, 0],
    ['st-bar', todayStr, 13, 21, 230, 290, 0],
    ['st-bar', todayStr, 18, 22, 240, 300, 0],
    ['st-bar', todayStr, 19, 26, 270, 330, 0],
  ];

  for (const [stId, dt, hour, cnt, avgSec, p90Sec, bn] of metricsSeed) {
    await executeSql(
      `INSERT INTO station_prep_metrics
        (id, station_id, metric_date, hour_bucket, completed_orders_count, avg_prep_seconds, p90_prep_seconds, is_bottleneck)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [uuidv4(), stId, dt, hour, cnt, avgSec, p90Sec, bn]
    );
  }

  // 11. Kitchen Settings
  const settings = [
    ['kitchen_name', 'Dapurku Resto & Kafe'],
    ['scheduler_interval_sec', '15'],
    ['bottleneck_threshold_pct', '125'],
    ['default_screen_mode', 'auto'],
    ['tv_theme', 'dark_high_contrast'],
    ['purchasing_alert_channels', 'IN_APP,WHATSAPP,EMAIL'],
    ['purchasing_alert_target', 'Staf Purchasing Internal (tanpa kirim ke supplier)'],
  ];
  for (const [k, v] of settings) {
    await executeSql(`INSERT INTO kitchen_settings (key_name, value_text) VALUES (?, ?)`, [k, v]);
  }

  console.log('[seed] Data awal Dapurku (18 bahan, 10 menu, 41 resep bahan-menu) berhasil dimasukkan!');
  await pool.end();
}

seed().catch((err) => {
  console.error('[seed] Gagal seeding database:', err);
  process.exit(1);
});
