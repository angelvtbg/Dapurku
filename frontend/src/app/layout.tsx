import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Dapurku — Smart Kitchen Display System (KDS)',
  description:
    'Smart Kitchen Display System dengan Adaptive Multi-Screen Architecture (Tablet Interactive Control View & TV Glanceable Kiosk Mode), Kitchen Bottleneck Analytics, Food Waste Report, dan Smart Auto-Replenishment.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-brand-bg text-brand-ink antialiased">{children}</body>
    </html>
  );
}
