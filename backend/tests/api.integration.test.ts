import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { executeSql, pool } from '../src/config/db';
import { env } from '../src/config/env';

const app = createApp();

let adminToken = '';
let purchasingToken = '';
let ownerToken = '';
let createdExternalId = `TEST-RES-${Date.now()}`;
let createdOrderId = '';
let completedRecipeOrderId = '';
let testIngredientId = '';

beforeAll(async () => {
  const loginAdmin = await request(app)
    .post('/api/auth/login')
    .send({ username: 'admin', password: 'dapurku123' });
  expect(loginAdmin.status).toBe(200);
  adminToken = loginAdmin.body.token;

  const loginPurch = await request(app)
    .post('/api/auth/login')
    .send({ username: 'purchasing', password: 'dapurku123' });
  expect(loginPurch.status).toBe(200);
  purchasingToken = loginPurch.body.token;

  const loginOwner = await request(app)
    .post('/api/auth/login')
    .send({ username: 'owner', password: 'dapurku123' });
  expect(loginOwner.status).toBe(200);
  ownerToken = loginOwner.body.token;
});

afterAll(async () => {
  // Clean up test-only records so seed state stays clean
  if (createdOrderId) {
    await executeSql(`DELETE FROM orders WHERE id = ?`, [createdOrderId]);
  }
  if (completedRecipeOrderId) {
    await executeSql(`DELETE FROM stock_movements WHERE reference_id = ?`, [completedRecipeOrderId]);
    await executeSql(`DELETE FROM orders WHERE id = ?`, [completedRecipeOrderId]);
  }
  if (testIngredientId) {
    await executeSql(`DELETE FROM purchasing_notifications WHERE ingredient_id = ?`, [testIngredientId]);
    await executeSql(`DELETE FROM purchase_order_drafts WHERE idempotency_key LIKE ?`, [
      `AUTO-ROP-${testIngredientId}%`,
    ]);
    await executeSql(`DELETE FROM food_waste_logs WHERE ingredient_id = ?`, [testIngredientId]);
    await executeSql(`DELETE FROM ingredients WHERE id = ?`, [testIngredientId]);
  }
  await pool.end();
});

describe('Dapurku Backend API Integration Tests (Live XAMPP MySQL)', () => {
  it('returns healthy status with MySQL connected', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body.database).toBe('connected');
  });

  it('allows TV Kiosk read-only token to read orders but blocks write operations (403)', async () => {
    const getOrders = await request(app)
      .get('/api/orders')
      .set('X-Kiosk-Token', env.kioskReadonlyToken);
    expect(getOrders.status).toBe(200);
    expect(Array.isArray(getOrders.body.orders)).toBe(true);

    const forbiddenWrite = await request(app)
      .post('/api/orders')
      .set('X-Kiosk-Token', env.kioskReadonlyToken)
      .send({
        customer_label: 'Meja 99',
        source: 'WALK_IN',
        items: [{ menu_id: 'nasi-goreng', quantity: 1 }],
      });
    expect(forbiddenWrite.status).toBe(403);
    expect(forbiddenWrite.body.error).toBe('FORBIDDEN_READONLY_KIOSK');
  });

  it('accepts partner reservation order, masks personal name, enforces idempotency, transitions statuses, and cancels', async () => {
    const arrival = new Date(Date.now() + 20 * 60_000).toISOString();
    const idempKey = `IDEMP-${Date.now()}`;

    const first = await request(app)
      .post('/api/integrations/orders')
      .set('X-API-Key', env.partnerApiKey)
      .set('Idempotency-Key', idempKey)
      .send({
        external_order_id: createdExternalId,
        customer_label: 'Andi Wijaya',
        arrival_estimate: arrival,
        source: 'RESERVATION',
        items: [
          { menu_id: 'tenderloin-steak', quantity: 2, notes: 'Medium' },
          { menu_id: 'es-teh', quantity: 2, notes: '' },
        ],
      });

    expect(first.status).toBe(201);
    expect(first.body.duplicate).toBe(false);
    expect(first.body.order.customer_label).toBe('Tamu A***');
    createdOrderId = first.body.order.id;

    // Duplicate send must return 200 duplicate=true with same order id
    const second = await request(app)
      .post('/api/integrations/orders')
      .set('X-API-Key', env.partnerApiKey)
      .set('Idempotency-Key', idempKey)
      .send({
        external_order_id: createdExternalId,
        customer_label: 'Andi Wijaya',
        arrival_estimate: arrival,
        source: 'RESERVATION',
        items: [{ menu_id: 'tenderloin-steak', quantity: 2, notes: 'Medium' }],
      });
    expect(second.status).toBe(200);
    expect(second.body.duplicate).toBe(true);
    expect(second.body.order.id).toBe(createdOrderId);

    // Pause -> Resume -> Cooking -> Ready
    const paused = await request(app)
      .post(`/api/orders/${createdOrderId}/pause`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ pause_reason: 'Tamu minta tunda sebentar' });
    expect(paused.status).toBe(200);
    expect(paused.body.order.status).toBe('PAUSED');

    const resumed = await request(app)
      .post(`/api/orders/${createdOrderId}/resume`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(resumed.status).toBe(200);
    expect(resumed.body.order.status).toBe('QUEUE');

    const cooking = await request(app)
      .patch(`/api/orders/${createdOrderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'COOKING' });
    expect(cooking.status).toBe(200);
    expect(cooking.body.order.status).toBe('COOKING');

    const ready = await request(app)
      .patch(`/api/orders/${createdOrderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'READY' });
    expect(ready.status).toBe(200);
    expect(ready.body.order.status).toBe('READY');

    // Cancel via partner integration endpoint
    const cancel = await request(app)
      .post(`/api/integrations/orders/${createdExternalId}/cancel`)
      .set('X-API-Key', env.partnerApiKey);
    expect(cancel.status).toBe(200);
    expect(cancel.body.order.status).toBe('CANCELLED');
  });

  it('serves Kitchen Bottleneck & Prep-Time Analytics per station', async () => {
    const prep = await request(app)
      .get('/api/analytics/prep-time?days=7')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(prep.status).toBe(200);
    expect(prep.body.analytics.stations.length).toBeGreaterThanOrEqual(4);

    const bn = await request(app)
      .get('/api/analytics/bottlenecks?days=7')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(bn.status).toBe(200);
    expect(bn.body.count).toBeGreaterThan(0);
    expect(bn.body.summary_banner).toContain('GRILL');
  });

  it('records Food Waste loss, auto-deducts stock, triggers Auto-Replenishment PO Draft & notifies ONLY Purchasing Staff', async () => {
    // 1. Create a fresh test ingredient near reorder point
    const createIng = await request(app)
      .post('/api/ingredients')
      .set('Authorization', `Bearer ${purchasingToken}`)
      .send({
        name: 'Udang Kupas Test',
        unit: 'kg',
        unit_cost: 120000,
        current_stock: 4.0,
        reorder_point: 3.0,
        default_reorder_qty: 10.0,
        default_supplier_id: 'sup-laut',
      });
    expect(createIng.status).toBe(201);
    testIngredientId = createIng.body.ingredient.id;
    expect(createIng.body.auto_po).toBeNull();

    // 2. Record 1.5 kg food waste -> loss = Rp 180.000, stock becomes 2.5 <= 3.0 -> triggers AUTO PO!
    const wasteRes = await request(app)
      .post('/api/waste-logs')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        ingredient_id: testIngredientId,
        quantity_wasted: 1.5,
        reason: 'EXPIRED',
        notes: 'Pengujian otomatis kedaluwarsa',
      });
    expect(wasteRes.status).toBe(201);
    expect(wasteRes.body.waste.estimated_loss_amount).toBe(180000);
    expect(wasteRes.body.stock_update.ingredient.current_stock).toBe(2.5);
    expect(wasteRes.body.stock_update.auto_po.created).toBe(true);

    const poDraft = wasteRes.body.stock_update.auto_po.draft;
    expect(poDraft.notified_to_role).toBe('PURCHASING');
    expect(poDraft.status).toBe('DRAFT');
    expect(poDraft.total_estimated_cost).toBe(1200000);

    // 3. Verify Food Waste Report reflects the recorded loss for Owner & Finance
    const reportRes = await request(app)
      .get('/api/reports/food-waste?days=7')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(reportRes.status).toBe(200);
    expect(reportRes.body.report.summary.total_loss_amount).toBeGreaterThanOrEqual(180000);

    // 4. Verify Purchasing Notification was created ONLY for internal purchasing staff
    const notifRes = await request(app)
      .get('/api/purchasing-notifications?limit=10')
      .set('Authorization', `Bearer ${purchasingToken}`);
    expect(notifRes.status).toBe(200);
    const matchingNotifs = notifRes.body.notifications.filter(
      (n: { po_draft_id: string | null }) => n.po_draft_id === poDraft.id
    );
    expect(matchingNotifs.length).toBeGreaterThanOrEqual(1);
    for (const n of matchingNotifs) {
      expect(String(n.recipient).toLowerCase()).not.toContain('lautprima');
    }

    // 5. Mark PO RECEIVED -> automatically replenishes stock (+10 kg => 12.5 kg)
    const recvRes = await request(app)
      .patch(`/api/purchase-orders/${poDraft.id}/status`)
      .set('Authorization', `Bearer ${purchasingToken}`)
      .send({ status: 'RECEIVED' });
    expect(recvRes.status).toBe(200);
    expect(recvRes.body.purchase_order.status).toBe('RECEIVED');

    const ingAfter = await request(app)
      .get('/api/ingredients')
      .set('Authorization', `Bearer ${purchasingToken}`);
    const found = ingAfter.body.ingredients.find((i: { id: string }) => i.id === testIngredientId);
    expect(found.current_stock).toBe(12.5);
    expect(found.is_low_stock).toBe(false);
  });

  it('auto-deducts menu recipe ingredients on COMPLETED order while skipping checklist-excluded ingredients (Tanpa Bakso Sapi)', async () => {
    // Verify menus return synced recipe ingredients & estimated portions
    const menusRes = await request(app)
      .get('/api/menus')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(menusRes.status).toBe(200);
    const nasgor = menusRes.body.menus.find((m: { code: string }) => m.code === 'nasi-goreng');
    expect(nasgor).toBeDefined();
    expect(nasgor.ingredients.length).toBeGreaterThanOrEqual(5);
    expect(typeof nasgor.estimated_portions_available).toBe('number');

    // Read stocks of Beras (kg) & Bakso Sapi (pcs) BEFORE order completion
    const ingBefore = await request(app)
      .get('/api/ingredients')
      .set('Authorization', `Bearer ${adminToken}`);
    const berasBefore = ingBefore.body.ingredients.find((i: { id: string }) => i.id === 'ing-beras').current_stock;
    const baksoBefore = ingBefore.body.ingredients.find((i: { id: string }) => i.id === 'ing-bakso').current_stock;
    const telurBefore = ingBefore.body.ingredients.find((i: { id: string }) => i.id === 'ing-telur').current_stock;

    // Create 2x Nasi Goreng Spesial with checklist exclusion: Tanpa Bakso Sapi (ing-bakso)
    const createOrd = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        customer_label: 'Meja 88',
        source: 'WALK_IN',
        items: [
          {
            menu_id: 'mn-nasgor',
            quantity: 2,
            excluded_ingredient_ids: ['ing-bakso'],
          },
        ],
      });
    expect(createOrd.status).toBe(201);
    completedRecipeOrderId = createOrd.body.order.id;
    expect(createOrd.body.order.items[0].excluded_ingredient_ids).toEqual(['ing-bakso']);
    expect(createOrd.body.order.items[0].notes).toContain('Tanpa Bakso Sapi');

    // Complete order -> must deduct Beras (2 * 180g = 0.36 kg) & Telur (2 * 1 pcs = 2 pcs), SKIP Bakso Sapi!
    const completeRes = await request(app)
      .patch(`/api/orders/${completedRecipeOrderId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'COMPLETED' });
    expect(completeRes.status).toBe(200);
    expect(completeRes.body.order.stock_deducted).toBe(true);
    expect(completeRes.body.stock_deduction.deducted.length).toBeGreaterThanOrEqual(4);

    const ingAfter = await request(app)
      .get('/api/ingredients')
      .set('Authorization', `Bearer ${adminToken}`);
    const berasAfter = ingAfter.body.ingredients.find((i: { id: string }) => i.id === 'ing-beras').current_stock;
    const baksoAfter = ingAfter.body.ingredients.find((i: { id: string }) => i.id === 'ing-bakso').current_stock;
    const telurAfter = ingAfter.body.ingredients.find((i: { id: string }) => i.id === 'ing-telur').current_stock;

    expect(Number((berasBefore - berasAfter).toFixed(3))).toBe(0.36);
    expect(Number((telurBefore - telurAfter).toFixed(3))).toBe(2);
    expect(baksoAfter).toBe(baksoBefore); // Excluded by checklist -> NOT deducted!

    // Verify stock_movements logged ORDER_COMPLETED
    const movRes = await request(app)
      .get('/api/stock-movements?limit=15')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(movRes.status).toBe(200);
    expect(
      movRes.body.movements.some(
        (m: { reference_id: string; movement_type: string }) =>
          m.reference_id === completedRecipeOrderId && m.movement_type === 'ORDER_COMPLETED'
      )
    ).toBe(true);

    // Restore deducted test stocks cleanly
    await executeSql(`UPDATE ingredients SET current_stock = ? WHERE id = 'ing-beras'`, [berasBefore]);
    await executeSql(`UPDATE ingredients SET current_stock = ? WHERE id = 'ing-telur'`, [telurBefore]);
  });
});
