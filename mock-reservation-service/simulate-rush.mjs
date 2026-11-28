const DAPURKU_API_URL = process.env.DAPURKU_API_URL || 'http://localhost:4000';
const PARTNER_API_KEY = process.env.PARTNER_API_KEY || 'dapurku-partner-key-2026';

async function main() {
  console.log(`[simulate-rush] Target: ${DAPURKU_API_URL}`);
  const batchId = Date.now();
  const menus = ['tenderloin-steak', 'nasi-goreng', 'salmon-grill', 'mie-goreng', 'kentang-goreng'];
  const drinks = ['es-teh', 'kopi-susu'];

  let okCount = 0;
  for (let i = 1; i <= 10; i++) {
    const extId = `RUSH-${batchId}-${i}`;
    const payload = {
      external_order_id: extId,
      customer_label: i % 3 === 0 ? `Walk-In #${i}` : `Meja ${10 + i}`,
      arrival_estimate: new Date(Date.now() + (8 + i * 2) * 60_000).toISOString(),
      source: i % 3 === 0 ? 'WALK_IN' : 'RESERVATION',
      items: [
        { menu_id: menus[i % menus.length], quantity: 1 + (i % 2), notes: i % 2 === 0 ? 'Less spicy' : '' },
        { menu_id: drinks[i % drinks.length], quantity: 2, notes: '' },
      ],
    };

    const res = await fetch(`${DAPURKU_API_URL}/api/integrations/orders`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': PARTNER_API_KEY,
        'Idempotency-Key': `IDEMP-${extId}`,
      },
      body: JSON.stringify(payload),
    });

    if (res.status === 201 || res.status === 200) okCount++;
    else console.error('Failed order', extId, res.status, await res.text());
  }

  console.log(`[simulate-rush] Berhasil mengirim ${okCount}/10 pesanan jam sibuk.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
