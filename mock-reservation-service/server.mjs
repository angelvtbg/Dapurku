import http from 'http';

const PORT = Number(process.env.MOCK_PORT || 4001);
const DAPURKU_API_URL = process.env.DAPURKU_API_URL || 'http://localhost:4000';
const PARTNER_API_KEY = process.env.PARTNER_API_KEY || 'dapurku-partner-key-2026';

const SAMPLE_MENUS = [
  'tenderloin-steak',
  'salmon-grill',
  'ayam-bakar',
  'nasi-goreng',
  'mie-goreng',
  'sapi-lada-hitam',
  'kentang-goreng',
  'calamari-ring',
  'es-teh',
  'kopi-susu',
];

async function sendOrderToDapurku(orderPayload, idempotencyKey) {
  const res = await fetch(`${DAPURKU_API_URL}/api/integrations/orders`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': PARTNER_API_KEY,
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify(orderPayload),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

function buildRandomOrder(idx = 1) {
  const extId = `MOCK-RES-${Date.now()}-${idx}`;
  const tableNum = Math.floor(1 + Math.random() * 25);
  const minutesAhead = Math.floor(8 + Math.random() * 22);
  const m1 = SAMPLE_MENUS[Math.floor(Math.random() * 6)];
  const m2 = SAMPLE_MENUS[6 + Math.floor(Math.random() * 4)];

  return {
    external_order_id: extId,
    customer_label: `Meja ${tableNum}`,
    arrival_estimate: new Date(Date.now() + minutesAhead * 60_000).toISOString(),
    source: idx % 4 === 0 ? 'WALK_IN' : 'RESERVATION',
    items: [
      { menu_id: m1, quantity: 1 + (idx % 3), notes: idx % 2 === 0 ? 'Tanpa cabe' : '' },
      { menu_id: m2, quantity: 1 + (idx % 2), notes: '' },
    ],
  };
}

const server = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  if (req.url === '/health' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ status: 'ok', service: 'mock-reservation-service', target: DAPURKU_API_URL }));
  }

  if (req.url === '/api/simulate/order' && req.method === 'POST') {
    const payload = buildRandomOrder(1);
    const result = await sendOrderToDapurku(payload, `IDEMP-${payload.external_order_id}`);
    res.writeHead(result.status, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify(result));
  }

  if (req.url === '/api/simulate/rush' && req.method === 'POST') {
    const results = [];
    for (let i = 1; i <= 10; i++) {
      const payload = buildRandomOrder(i);
      const r = await sendOrderToDapurku(payload, `IDEMP-${payload.external_order_id}`);
      results.push({ external_order_id: payload.external_order_id, status: r.status });
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ sent: results.length, results }));
  }

  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(`
    <!doctype html>
    <html lang="id">
      <head><meta charset="utf-8" /><title>Mock Reservation Service - Dapurku</title></head>
      <body style="font-family:sans-serif;max-width:640px;margin:40px auto;padding:20px;background:#F7FBFA;color:#18332F;">
        <h1>Mock Reservation Partner Service</h1>
        <p>Target Backend Dapurku: <code>${DAPURKU_API_URL}</code></p>
        <button onclick="send('/api/simulate/order')" style="padding:12px 18px;background:#80CBC4;border:none;border-radius:10px;font-weight:bold;cursor:pointer;margin-right:8px;">
          Kirim 1 Pesanan Reservasi
        </button>
        <button onclick="send('/api/simulate/rush')" style="padding:12px 18px;background:#18332F;color:#80CBC4;border:none;border-radius:10px;font-weight:bold;cursor:pointer;">
          Simulasi Jam Sibuk (10 Pesanan)
        </button>
        <pre id="out" style="margin-top:20px;padding:16px;background:#fff;border:1px solid #D7E6E3;border-radius:12px;overflow:auto;"></pre>
        <script>
          async function send(url) {
            document.getElementById('out').textContent = 'Mengirim...';
            const r = await fetch(url, { method: 'POST' });
            document.getElementById('out').textContent = JSON.stringify(await r.json(), null, 2);
          }
        </script>
      </body>
    </html>
  `);
});

server.listen(PORT, () => {
  console.log(`[mock-reservation] Listening on http://localhost:${PORT} -> target ${DAPURKU_API_URL}`);
});
