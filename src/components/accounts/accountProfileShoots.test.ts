import { describe, expect, it } from 'vitest';
import type { ShootData } from '@/types/shoots';
import { getAccountProfileShootDate, getAccountProfileShoots } from './accountProfileShoots';

const NOW = new Date('2026-12-05T04:00:00Z');

const shoot = (id: string, scheduledDate: string, status = 'scheduled', fields: Partial<ShootData> = {}) =>
  ({ id, scheduledDate, status, time: '', timezone: 'America/New_York', ...fields }) as ShootData;

describe('getAccountProfileShoots', () => {
  it('counts unique shoots, keeps all statuses in history, and shows upcoming appointments first', () => {
    const records = [
      shoot('past', '2026-12-02'),
      shoot('later', '2026-12-08', 'booked'),
      shoot('cancelled', '2026-12-07', 'cancelled', { completedDate: '2026-12-01' }),
      shoot('held', '2026-12-06', 'on_hold'),
      shoot('today', '2026-12-04'),
      shoot('delivered', '2026-12-03', 'scheduled', { workflowStatus: 'client_delivered' }),
      shoot('reopened', '2026-11-30', 'delivered', { completedDate: '2026-12-01', hasActiveWork: true }),
      shoot('declined', '2026-12-11', 'declined'),
      shoot('requested', '2026-12-10', 'requested'),
      shoot('unscheduled', ''),
      shoot('delivered', '2026-12-03', 'scheduled', { workflowStatus: 'client_delivered' }),
    ];

    const summary = getAccountProfileShoots(records, NOW);

    expect(summary).toMatchObject({ totalShoots: 10, completedShoots: 1, upcomingShoots: 2, lastShootDate: '2026-12-03' });
    expect(summary.shoots.map((record) => record.id)).toEqual([
      'today', 'later', 'declined', 'requested', 'cancelled', 'held', 'delivered', 'past', 'reopened', 'unscheduled',
    ]);
  });

  it('uses the booking instant on the same day for timed appointments', () => {
    const before = shoot('earlier', '2026-12-04', 'scheduled', { scheduledInstant: '2026-12-05T03:00:00Z' });
    const after = shoot('next', '2026-12-04', 'scheduled', { scheduledInstant: '2026-12-05T05:00:00Z' });

    expect(getAccountProfileShoots([before, after], NOW)).toMatchObject({
      shoots: [after, before], totalShoots: 2, completedShoots: 0, upcomingShoots: 1, lastShootDate: '2026-12-04',
    });
  });

  it('uses completion only when an actual booking date is unavailable', () => {
    const booked = shoot('booked', '2026-12-01', 'delivered', { completedDate: '2026-12-04T05:00:00Z' });
    const imported = shoot('imported', '', 'delivered', { completedDate: '2026-12-02T05:00:00Z' });
    const undated = shoot('undated', '', 'delivered');

    expect(getAccountProfileShootDate(booked)).toBe('2026-12-01');
    expect(getAccountProfileShootDate(imported)).toBe('2026-12-02');
    expect(getAccountProfileShootDate(undated)).toBeNull();
    expect(getAccountProfileShoots([booked, imported, undated], NOW).lastShootDate).toBe('2026-12-02');
  });
});
