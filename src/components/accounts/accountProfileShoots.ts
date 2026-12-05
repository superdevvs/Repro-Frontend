import type { UserRole } from '@/types/auth';
import type { ShootData } from '@/types/shoots';
import { getShootDisplayStatus, hasActiveShootWork } from '@/utils/activeShootWork';
import { getShootStartInstantMs } from '@/utils/clientContactVisibility';
import { calendarDayInTimeZone } from '@/utils/dashboardShootSchedule';
import { extractLocalYmd, getShootLocalDate } from '@/utils/shootLocalDate';

const ACCOUNT_SHOOT_FILTERS = {
  client: 'client_id',
  photographer: 'photographer_id',
  editor: 'editor_id',
  salesRep: 'sales_rep_id',
  admin: 'created_by_id',
  superadmin: 'created_by_id',
  editing_manager: 'created_by_id',
} as const satisfies Record<UserRole, string>;

const SCHEDULED_STATUS = new Set(['scheduled', 'booked', 'confirmed', 'raw_upload_pending']);
const COMPLETED_STATUS = new Set([
  'completed', 'delivered', 'finalized', 'ready_for_client', 'admin_verified',
  'client_delivered', 'delivered_to_client', 'workflow_completed',
]);
const CANCELLED_STATUS = new Set(['cancelled', 'canceled', 'declined', 'no_show']);
const HELD_STATUS = new Set(['on_hold', 'hold_on', 'hold']);

export const getAccountProfileShootFilter = (role: UserRole) => ACCOUNT_SHOOT_FILTERS[role];

export const getAccountProfileShootDate = (shoot: ShootData) =>
  getShootLocalDate(shoot) ?? extractLocalYmd(shoot.completedDate);

export function getAccountProfileShoots(shoots: ShootData[], now = new Date()) {
  const uniqueShoots = new Map(shoots.map((shoot) => [String(shoot.id), shoot]));
  const todayByTimezone = new Map<string, string>();
  const nowMs = now.getTime();
  let completedShoots = 0;
  let upcomingShoots = 0;
  let lastShootDate: string | undefined;

  const rows = Array.from(uniqueShoots.values(), (shoot) => {
    const status = getShootDisplayStatus(shoot).trim().toLowerCase();
    const bookedDay = getShootLocalDate(shoot);
    const completedDay = extractLocalYmd(shoot.completedDate);
    const timezone = shoot.scheduleTimezone || shoot.timezone || 'America/New_York';
    const today = todayByTimezone.get(timezone) ?? calendarDayInTimeZone(now, timezone);
    todayByTimezone.set(timezone, today);
    // Date-only bookings stay upcoming through their local calendar day.
    const scheduledInstant = shoot.scheduledInstant || shoot.scheduled_instant;
    const start = scheduledInstant || shoot.time
      ? getShootStartInstantMs({ scheduledInstant, scheduledDate: bookedDay, time: shoot.time, timezone })
      : null;
    const inFuture = start != null ? start >= nowMs : bookedDay != null && bookedDay >= today;
    const cancelled = CANCELLED_STATUS.has(status);
    const completed = !cancelled && !hasActiveShootWork(shoot)
      && (completedDay != null || COMPLETED_STATUS.has(status));
    const upcoming = !completed && SCHEDULED_STATUS.has(status) && inFuture;
    const bookedInPast = bookedDay != null && (start != null ? start < nowMs : bookedDay < today);

    if (completed) completedShoots++;
    if (upcoming) upcomingShoots++;

    const attendedDay = completed
      ? (bookedDay && bookedDay <= today ? bookedDay : completedDay)
      : (bookedInPast && !cancelled && !HELD_STATUS.has(status) && status !== 'requested' ? bookedDay : null);
    if (attendedDay && (!lastShootDate || attendedDay > lastShootDate)) lastShootDate = attendedDay;

    const recordDate = bookedDay ?? completedDay;
    const orderTime = start ?? (recordDate ? Date.parse(recordDate) : Number.MIN_SAFE_INTEGER);
    return { shoot, orderTime, upcoming };
  });

  rows.sort((a, b) => {
    if (a.upcoming !== b.upcoming) return a.upcoming ? -1 : 1;
    return a.upcoming ? a.orderTime - b.orderTime : b.orderTime - a.orderTime;
  });

  return { shoots: rows.map((row) => row.shoot), totalShoots: rows.length, completedShoots, upcomingShoots, lastShootDate };
}
