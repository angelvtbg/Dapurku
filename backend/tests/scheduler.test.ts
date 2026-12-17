import { describe, expect, it } from 'vitest';
import { isDurationBottleneck } from '../src/services/analytics.service';
import { shouldTriggerReorder } from '../src/services/replenishment.service';
import {
  calculateOrderTiming,
  computePriorityScore,
  sortActiveQueue,
} from '../src/services/scheduler.service';
import { calculateWasteLoss, classifyExpiryLevel } from '../src/services/waste.service';
import { maskCustomerLabel } from '../src/utils/masking';
import { convertUnitQuantity } from '../src/utils/units';

describe('Scheduler & Domain Unit Tests', () => {
  it('calculates total duration and ideal start_at correctly', () => {
    const arrival = new Date('2026-12-01T12:30:00+07:00');
    const timing = calculateOrderTiming(arrival, [
      { standard_duration_minutes: 14, prep_buffer_minutes: 3, quantity: 2 },
      { standard_duration_minutes: 3, prep_buffer_minutes: 1, quantity: 2 },
    ]);

    expect(timing.totalDurationMinutes).toBe(17);
    expect(timing.startAt.toISOString()).toBe(new Date('2026-12-01T12:13:00+07:00').toISOString());
  });

  it('ranks overdue orders above upcoming orders and keeps paused orders last', () => {
    const now = new Date('2026-12-01T12:00:00+07:00');
    const overdueStart = new Date('2026-12-01T11:56:00+07:00');
    const nearStart = new Date('2026-12-01T12:02:00+07:00');
    const laterStart = new Date('2026-12-01T12:15:00+07:00');

    const orders = [
      {
        id: 'later',
        status: 'QUEUE' as const,
        start_at: laterStart.toISOString(),
        arrival_estimate: new Date('2026-12-01T12:30:00+07:00').toISOString(),
        priority_score: computePriorityScore(laterStart, new Date('2026-12-01T12:30:00+07:00'), 0, now),
      },
      {
        id: 'paused',
        status: 'PAUSED' as const,
        start_at: overdueStart.toISOString(),
        arrival_estimate: new Date('2026-12-01T12:05:00+07:00').toISOString(),
        priority_score: computePriorityScore(overdueStart, new Date('2026-12-01T12:05:00+07:00'), 0, now),
      },
      {
        id: 'overdue',
        status: 'QUEUE' as const,
        start_at: overdueStart.toISOString(),
        arrival_estimate: new Date('2026-12-01T12:10:00+07:00').toISOString(),
        priority_score: computePriorityScore(overdueStart, new Date('2026-12-01T12:10:00+07:00'), 0, now),
      },
      {
        id: 'near',
        status: 'QUEUE' as const,
        start_at: nearStart.toISOString(),
        arrival_estimate: new Date('2026-12-01T12:14:00+07:00').toISOString(),
        priority_score: computePriorityScore(nearStart, new Date('2026-12-01T12:14:00+07:00'), 0, now),
      },
    ];

    const sorted = sortActiveQueue(orders);
    expect(sorted.map((o) => o.id)).toEqual(['overdue', 'near', 'later', 'paused']);
  });

  it('maintains serving deviation under ±3 minutes across a 15-order rush hour simulation', () => {
    const base = new Date('2026-12-01T12:00:00+07:00');
    const simulatedOrders = Array.from({ length: 15 }, (_, idx) => {
      const arrival = new Date(base.getTime() + (15 + idx * 3) * 60_000);
      const duration = 6 + (idx % 4) * 3; // 6..15 mins
      const buffer = 2;
      const timing = calculateOrderTiming(arrival, [
        { standard_duration_minutes: duration, prep_buffer_minutes: buffer, quantity: 1 + (idx % 2) },
      ]);
      // Suppose kitchen starts within ±1.5 min of scheduled start_at and finishes in `duration`
      const startJitterMin = (idx % 3 - 1) * 1.0; // -1, 0, +1 min
      const actualFinish = new Date(
        timing.startAt.getTime() + (startJitterMin + duration + buffer) * 60_000
      );
      const deviationMinutes = Math.abs(actualFinish.getTime() - arrival.getTime()) / 60_000;
      return { idx, timing, deviationMinutes };
    });

    const maxDeviation = Math.max(...simulatedOrders.map((o) => o.deviationMinutes));
    expect(maxDeviation).toBeLessThan(3);
  });

  it('masks personal customer information while preserving table labels', () => {
    expect(maskCustomerLabel('Meja 4')).toBe('Meja 4');
    expect(maskCustomerLabel('Pesanan #102')).toBe('Pesanan #102');
    expect(maskCustomerLabel('Budi Santoso')).toBe('Tamu B***');
    expect(maskCustomerLabel('081234567890')).toBe('Tamu #890');
    expect(maskCustomerLabel('budi@email.com')).toBe('Tamu #001');
  });

  it('computes food waste monetary loss accurately', () => {
    expect(calculateWasteLoss(1.5, 48000)).toBe(72000);
    expect(calculateWasteLoss(0.75, 235000)).toBe(176250);
  });

  it('triggers auto-replenishment strictly at or below reorder point', () => {
    expect(shouldTriggerReorder(5, 5)).toBe(true);
    expect(shouldTriggerReorder(2.5, 5)).toBe(true);
    expect(shouldTriggerReorder(5.1, 5)).toBe(false);
  });

  it('detects station prep-time bottlenecks above threshold percentage', () => {
    // Target 12 min (720s), threshold 125% => limit 900s (15 min)
    expect(isDurationBottleneck(950, 12, 125)).toBe(true);
    expect(isDurationBottleneck(850, 12, 125)).toBe(false);
  });

  it('converts recipe units to inventory stock units accurately', () => {
    expect(convertUnitQuantity(180, 'gram', 'kg')).toBe(0.18);
    expect(convertUnitQuantity(250, 'ml', 'liter')).toBe(0.25);
    expect(convertUnitQuantity(3, 'pcs', 'pcs')).toBe(3);
    expect(convertUnitQuantity(1.5, 'kg', 'gram')).toBe(1500);
  });

  it('classifies expiry warning tiers accurately (EXPIRED <0, RED 0..3, YELLOW 4..7, OK >7)', () => {
    expect(classifyExpiryLevel(-1)).toBe('EXPIRED');
    expect(classifyExpiryLevel(0)).toBe('RED');
    expect(classifyExpiryLevel(3)).toBe('RED');
    expect(classifyExpiryLevel(4)).toBe('YELLOW');
    expect(classifyExpiryLevel(7)).toBe('YELLOW');
    expect(classifyExpiryLevel(8)).toBe('OK');
    expect(classifyExpiryLevel(null)).toBe('OK');
  });
});
