import { addDays, reminderDates, reminderStageLabel, reminderStages, type ReminderStage } from '../../../../convex/rentRules';
import type { Tone } from '../shared';

// Pure helpers for the Rent Management screens. Dates are YYYY-MM-DD strings
// in Africa/Lagos time, exactly as the server stores them.

export type PeriodState = 'paid' | 'overdue' | 'upcoming';
export type PeriodLike = { status: 'unpaid' | 'paid'; dueDate: string };

export const DUE_SOON_DAYS = 30;

export function periodState(period: PeriodLike, today: string): PeriodState {
  if (period.status === 'paid') return 'paid';
  return period.dueDate < today ? 'overdue' : 'upcoming';
}

export function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / 86400000);
}

/** Unpaid and due within the next DUE_SOON_DAYS (including today). */
export function isDueSoon(period: PeriodLike, today: string) {
  return period.status === 'unpaid' && period.dueDate >= today && period.dueDate <= addDays(today, DUE_SOON_DAYS);
}

export function dueLabel(period: PeriodLike, today: string) {
  if (period.status === 'paid') return 'Paid';
  const days = daysBetween(today, period.dueDate);
  if (days < 0) return `${-days} day${days === -1 ? '' : 's'} overdue`;
  if (days === 0) return 'Due today';
  return `Due in ${days} day${days === 1 ? '' : 's'}`;
}

export const reminderStatusMeta: Record<string, { label: string; tone: Tone }> = {
  queued: { label: 'Queued', tone: 'blue' },
  sending: { label: 'Sending', tone: 'blue' },
  accepted: { label: 'Accepted by provider', tone: 'green' },
  failed: { label: 'Failed', tone: 'rose' },
  unknown: { label: 'Delivery unknown', tone: 'amber' },
  not_configured: { label: 'Not configured, not sent', tone: 'amber' },
  cancelled: { label: 'Cancelled', tone: 'slate' },
};
export const reminderStatusLabel = (status: string) => reminderStatusMeta[status]?.label ?? status.replaceAll('_', ' ');

export const channelLabel: Record<string, string> = { email: 'Tenant email', whatsapp: 'Tenant WhatsApp', office: 'Office email' };

export type ScheduledReminder = { date: string; stage: ReminderStage; stageLabel: string; periodId: string; dueDate: string };

/**
 * The reminders still to go out for the unpaid periods given, from today on and
 * not further than `horizonDays` ahead. A stage that already has a log entry is
 * left out: it is no longer upcoming.
 */
export function upcomingReminders<P extends PeriodLike & { _id: string }>(
  periods: P[],
  today: string,
  alreadyLogged: (periodId: string, stage: ReminderStage) => boolean,
  horizonDays = 62,
) {
  const limit = addDays(today, horizonDays);
  const rows: (ScheduledReminder & { period: P })[] = [];
  for (const period of periods) {
    if (period.status !== 'unpaid') continue;
    const dates = reminderDates(period.dueDate);
    for (const stage of reminderStages) {
      const date = dates[stage];
      if (date < today || date > limit || alreadyLogged(period._id, stage)) continue;
      rows.push({ date, stage, stageLabel: reminderStageLabel[stage], periodId: period._id, dueDate: period.dueDate, period });
    }
  }
  return rows.sort((a, b) => a.date.localeCompare(b.date) || a.dueDate.localeCompare(b.dueDate));
}

/** A friendly "Tue 14 Apr 2026" for a YYYY-MM-DD string. */
export function prettyDate(date: string) {
  if (!date) return 'Not set';
  return new Date(date + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/**
 * "9 Dec 2026, 09:00 (Lagos)" for a timestamp in milliseconds. Reminders run on Lagos time,
 * so every staff member sees the same clock whatever time zone their device uses.
 */
export function prettyDateTime(timestamp: number) {
  const time = new Date(timestamp).toLocaleString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Africa/Lagos',
  });
  return `${time} (Lagos)`;
}

/** Where one tenant stands: the earliest unpaid rent, else "paid up", else no rent period yet. */
export function tenantRentState<P extends PeriodLike>(periods: P[], today: string): { label: string; tone: Tone } {
  const unpaid = periods.filter((period) => period.status === 'unpaid').sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  if (unpaid.length) return { label: dueLabel(unpaid[0], today), tone: periodState(unpaid[0], today) === 'overdue' ? 'rose' : 'gold' };
  return periods.length ? { label: 'Paid up', tone: 'green' } : { label: 'No rent period yet', tone: 'slate' };
}
