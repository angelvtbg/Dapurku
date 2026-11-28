import { OrderDTO, OrderSource } from '../types';

export interface SchedulableItem {
  standard_duration_minutes: number;
  prep_buffer_minutes: number;
  quantity?: number;
}

export interface OrderTimingResult {
  totalDurationMinutes: number;
  startAt: Date;
}

/**
 * Calculates total cooking+prep duration and ideal start_at timestamp:
 *   total_duration = standard_duration_minutes + prep_buffer_minutes
 *   time_to_start = arrival_estimate - total_duration
 * For multi-item orders, the longest item dictates when cooking should start
 * so all dishes finish synchronized with guest arrival.
 */
export function calculateOrderTiming(
  arrivalEstimate: Date,
  items: SchedulableItem[],
  source: OrderSource = 'RESERVATION',
  now: Date = new Date()
): OrderTimingResult {
  if (items.length === 0) {
    return { totalDurationMinutes: 10, startAt: new Date(arrivalEstimate.getTime() - 10 * 60_000) };
  }

  const maxItemDuration = items.reduce((max, item) => {
    const base = item.standard_duration_minutes + item.prep_buffer_minutes;
    // Slight batch overhead (+1 min per extra 3 portions of the same dish)
    const qtyExtra = item.quantity && item.quantity > 3 ? Math.floor((item.quantity - 1) / 3) : 0;
    return Math.max(max, base + qtyExtra);
  }, 1);

  if (source === 'WALK_IN') {
    // Walk-in guests are already on-site; ideal start is immediately unless a future arrival is set
    const computedStart = new Date(arrivalEstimate.getTime() - maxItemDuration * 60_000);
    const startAt = computedStart.getTime() > now.getTime() ? computedStart : now;
    return { totalDurationMinutes: maxItemDuration, startAt };
  }

  const startAt = new Date(arrivalEstimate.getTime() - maxItemDuration * 60_000);
  return { totalDurationMinutes: maxItemDuration, startAt };
}

/**
 * Computes numeric priority score (higher score = higher priority in Queue):
 * 1. Overdue orders (start_at <= now) rank at the top, most overdue first.
 * 2. Upcoming orders with earliest start_at rank next.
 * 3. Earlier arrival_estimate breaks ties.
 * 4. manual_priority allows manager override (+1 = 60 seconds priority boost).
 */
export function computePriorityScore(
  startAt: Date,
  arrivalEstimate: Date,
  manualPriority = 0,
  now: Date = new Date()
): number {
  const startDiffSec = Math.round((startAt.getTime() - now.getTime()) / 1000);
  const arrivalDiffSec = Math.round((arrivalEstimate.getTime() - now.getTime()) / 1000);

  // Overdue bonus ensures late orders always float above upcoming orders
  const overdueBonus = startDiffSec <= 0 ? 100_000 : 0;
  // Earlier start time -> more negative startDiffSec -> higher (-startDiffSec)
  // Tie-breaker: earlier arrival time -> slightly higher (-arrivalDiffSec * 0.01)
  return overdueBonus - startDiffSec - arrivalDiffSec * 0.01 + manualPriority * 60;
}

export function sortActiveQueue<
  T extends Pick<OrderDTO, 'status' | 'priority_score' | 'start_at' | 'arrival_estimate'>
>(orders: T[]): T[] {
  return [...orders].sort((a, b) => {
    // Paused orders never jump ahead of active QUEUE items
    if (a.status === 'PAUSED' && b.status !== 'PAUSED') return 1;
    if (b.status === 'PAUSED' && a.status !== 'PAUSED') return -1;

    if (b.priority_score !== a.priority_score) {
      return b.priority_score - a.priority_score;
    }
    const startCmp = new Date(a.start_at).getTime() - new Date(b.start_at).getTime();
    if (startCmp !== 0) return startCmp;
    return new Date(a.arrival_estimate).getTime() - new Date(b.arrival_estimate).getTime();
  });
}
