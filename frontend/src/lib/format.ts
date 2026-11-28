import { POStatus, UserRole, WasteReason } from '@/types';

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

export function formatClock(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatClockWithSeconds(date: Date): string {
  return date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function formatDateShort(isoOrDate: string | Date | null): string {
  if (!isoOrDate) return '-';
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatCountdownMMSS(totalSeconds: number): string {
  const neg = totalSeconds < 0;
  const abs = Math.abs(Math.round(totalSeconds));
  const mins = Math.floor(abs / 60);
  const secs = abs % 60;
  const str = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  return neg ? `-${str}` : str;
}

export const WASTE_REASON_LABELS: Record<WasteReason, string> = {
  SPOILED: 'Busuk / Rusak',
  EXPIRED: 'Kedaluwarsa',
  COOKING_FAILED: 'Gagal Masak',
  OTHER: 'Lainnya',
};

export const PO_STATUS_LABELS: Record<POStatus, string> = {
  DRAFT: 'Draf Otomatis',
  REVIEWED: 'Ditinjau Purchasing',
  APPROVED: 'Disetujui',
  ORDERED: 'Sudah Dipesan',
  RECEIVED: 'Diterima Gudang',
  CANCELLED: 'Dibatalkan',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  KOKI: 'Koki Dapur',
  HEAD_CHEF: 'Head Chef & Ops',
  PURCHASING: 'Purchasing & Gudang',
  OWNER_FINANCE: 'Owner & Finance',
  ADMIN: 'Administrator',
  TV_KIOSK: 'TV Kiosk (Read-Only)',
};
