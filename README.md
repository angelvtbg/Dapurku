# Dapurku — Smart Kitchen Display System (KDS)

Aplikasi **Smart Kitchen Display System (KDS)** berbasis web dengan **Adaptive Multi-Screen Architecture** untuk **Tablet** (*Interactive Control View*) dan **TV** (*Glanceable Kiosk / Kitchen Display Mode*), dibangun menggunakan **Next.js**, **Node.js (Express + WebSocket)**, dan **MySQL / MariaDB (XAMPP)**.

## Fitur Utama

1. **Smart KDS Queue / Cooking / Ready & Penjadwalan Kedatangan**
   - Menghitung `time_to_start = arrival_estimate - (standard_duration_minutes + prep_buffer_minutes)`.
   - Prioritas otomatis pesanan terlambat, jeda/lanjutkan pesanan, penyamaran label pelanggan, dan sinkronisasi *real time* via WebSocket.
2. **Adaptive Multi-Screen Architecture (Tablet & TV)**
   - **Interactive Control View (Tablet):** `http://localhost:3005/control` — tombol sentuh besar (>= 48px), manajemen menu, pesanan manual, jeda, dan akses seluruh modul.
   - **Glanceable Kiosk / Kitchen Display Mode (TV):** `http://localhost:3005/tv` (mendukung filter stasiun mis. `/tv?station=GRILL`) — mode *read-only* layar besar jarak pandang 2–4 meter dengan *Wake Lock*, hitung mundur raksasa, dan ticker peringatan bottleneck & stok kritis.
3. **Kitchen Bottleneck & Prep-Time Analytics** (`/analytics` — *Head Chef & Manajer Operasional*)
   - Mengukur rata-rata & P90 durasi penyelesaian masak per stasiun, *heatmap* jam sibuk, serta rekomendasi alur kerja & penambahan personel.
4. **Food Waste & Expiry Loss Report** (`/waste` — *Owner & Finance*)
   - Mencatat bahan terbuang (`SPOILED`, `EXPIRED`, `COOKING_FAILED`), menghitung nominal kerugian *food cost* otomatis, peringatan bahan hampir kedaluwarsa, dan rekomendasi penyesuaian pembelian minggu depan.
5. **Smart Auto-Replenishment & Purchasing Alert** (`/replenishment` — *Purchasing & Kepala Gudang*)
   - Saat stok menyentuh batas *reorder point* (ROP), sistem otomatis membuat draf *Purchase Order* (PO) secara idempoten dan mengirim notifikasi **khusus ke staf purchasing internal** (tidak dikirim otomatis ke supplier).

## Akun Demo RBAC (Password: `dapurku123`)

| Username | Peran | Fokus Modul |
|---|---|---|
| `koki` | Koki Dapur | Antrean KDS (`/control`) & input waste |
| `chef` | Head Chef & Manajer Operasional | Analitik Stasiun (`/analytics`) & Menu (`/menus`) |
| `purchasing` | Staf Purchasing & Kepala Gudang | Stok & Draf PO (`/replenishment`) |
| `owner` | Owner & Finance | Laporan Food Waste (`/waste`) |
| `admin` | Administrator | Akses penuh semua modul |

## Cara Menjalankan (dengan XAMPP MySQL Aktif)

### 1. Database MySQL (XAMPP)
Pastikan layanan **MySQL** pada XAMPP aktif di port `3306`, lalu jalankan migrasi dan seed:
```powershell
cd dapurku/backend
npm.cmd run db:setup
```

### 2. Jalankan Backend (Port `4000`)
```powershell
cd dapurku/backend
npm.cmd run dev
```

### 3. Jalankan Frontend Next.js (Port `3005`)
```powershell
cd dapurku/frontend
npm.cmd run dev
```

### 4. (Opsional) Mock Reservation Service (Port `4001`)
```powershell
cd dapurku/mock-reservation-service
npm.cmd start
```

## Pengujian Otomatis

```powershell
cd dapurku/backend
npm.cmd test
```
