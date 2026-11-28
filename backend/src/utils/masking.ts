/**
 * Masks sensitive customer data so kitchen displays only show table/queue labels
 * and never display full names, phone numbers, emails, or street addresses.
 */
export function maskCustomerLabel(rawLabel: string): string {
  const cleaned = rawLabel.trim();
  if (!cleaned) return 'Tamu #000';

  // Safe table / order / queue labels pass through intact
  if (/^(Meja|Table|Pesanan|Order|Antrean|Walk-?In)\s*[#A-Za-z0-9-]+$/i.test(cleaned)) {
    return cleaned.slice(0, 40);
  }

  // Strip phone numbers or emails if accidentally sent
  if (/\d{7,}/.test(cleaned) || cleaned.includes('@')) {
    const digits = cleaned.replace(/\D/g, '');
    const suffix = digits.slice(-3) || '001';
    return `Tamu #${suffix}`;
  }

  // Mask personal name: "Budi Santoso" -> "Tamu B***"
  const firstToken = cleaned.split(/\s+/)[0] || 'T';
  const initial = firstToken.charAt(0).toUpperCase();
  return `Tamu ${initial}***`;
}
