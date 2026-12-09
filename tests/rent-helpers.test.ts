import { expect, test } from 'vitest';
import {
  daysBetween, dueLabel, isDueSoon, periodState, prettyDate, prettyDateTime, tenantRentState, upcomingReminders,
} from '../src/pages/portal/rent/helpers';

const TODAY = '2027-03-10';
const unpaid = (dueDate: string, _id = dueDate) => ({ _id, dueDate, status: 'unpaid' as const });
const paid = (dueDate: string, _id = dueDate) => ({ _id, dueDate, status: 'paid' as const });

test('a rent is paid, overdue or upcoming, and "due soon" covers the next 30 days', () => {
  expect(periodState(paid('2020-01-01'), TODAY)).toBe('paid');
  expect(periodState(unpaid('2027-03-09'), TODAY)).toBe('overdue');
  expect(periodState(unpaid('2027-03-10'), TODAY)).toBe('upcoming'); // due today is not yet overdue
  expect(isDueSoon(unpaid('2027-03-10'), TODAY)).toBe(true);
  expect(isDueSoon(unpaid('2027-04-09'), TODAY)).toBe(true); // 30 days ahead
  expect(isDueSoon(unpaid('2027-04-10'), TODAY)).toBe(false); // 31 days ahead
  expect(isDueSoon(unpaid('2027-03-09'), TODAY)).toBe(false); // overdue is counted separately
  expect(isDueSoon(paid('2027-03-20'), TODAY)).toBe(false);
});

test('labels count whole days and handle the singular', () => {
  expect(daysBetween('2027-02-28', '2027-03-01')).toBe(1);
  expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2); // leap year
  expect(dueLabel(unpaid('2027-03-10'), TODAY)).toBe('Due today');
  expect(dueLabel(unpaid('2027-03-11'), TODAY)).toBe('Due in 1 day');
  expect(dueLabel(unpaid('2027-03-17'), TODAY)).toBe('Due in 7 days');
  expect(dueLabel(unpaid('2027-03-09'), TODAY)).toBe('1 day overdue');
  expect(dueLabel(unpaid('2027-03-01'), TODAY)).toBe('9 days overdue');
  expect(dueLabel(paid('2027-03-01'), TODAY)).toBe('Paid');
});

test('a tenant’s state is the earliest unpaid rent, else paid up, else no rent yet', () => {
  expect(tenantRentState([], TODAY)).toEqual({ label: 'No rent period yet', tone: 'slate' });
  expect(tenantRentState([paid('2026-05-01')], TODAY)).toEqual({ label: 'Paid up', tone: 'green' });
  expect(tenantRentState([paid('2026-05-01'), unpaid('2027-09-01'), unpaid('2027-03-01')], TODAY)).toEqual({ label: '9 days overdue', tone: 'rose' });
  expect(tenantRentState([unpaid('2027-03-20')], TODAY)).toEqual({ label: 'Due in 10 days', tone: 'gold' });
});

test('upcoming reminders cover each unpaid rent once per stage, in date order', () => {
  const periods = [unpaid('2027-03-31', 'a'), unpaid('2027-04-05', 'b'), paid('2027-03-20', 'c')];
  const rows = upcomingReminders(periods, '2027-02-27', () => false);
  expect(rows.map((r) => [r.date, r.stage, r.periodId])).toEqual([
    ['2027-02-28', 'month', 'a'], // 31 March -> last day of February
    ['2027-03-05', 'month', 'b'],
    ['2027-03-17', '14days', 'a'],
    ['2027-03-22', '14days', 'b'],
    ['2027-03-24', '7days', 'a'],
    ['2027-03-29', '7days', 'b'],
  ]);
});

test('reminders already logged, already past or far in the future are not "upcoming"', () => {
  const periods = [unpaid('2027-03-31', 'a')];
  expect(upcomingReminders(periods, '2027-03-01', () => false).map((r) => r.stage)).toEqual(['14days', '7days']); // the month stage was on 28 Feb
  expect(upcomingReminders(periods, '2027-02-27', (id, stage) => id === 'a' && stage === 'month').map((r) => r.stage)).toEqual(['14days', '7days']);
  expect(upcomingReminders([unpaid('2028-03-31', 'z')], '2027-03-10', () => false)).toEqual([]);
  expect(upcomingReminders([unpaid('2027-05-05', 'y')], '2027-03-10', () => false, 62).map((r) => r.date)).toEqual(['2027-04-05', '2027-04-21', '2027-04-28']);
});

test('dates are shown in a friendly form, and a blank one says so', () => {
  expect(prettyDate('2027-03-10')).toBe('Wed, 10 Mar 2027');
  expect(prettyDate('')).toBe('Not set');
});

test('timestamps are shown on Lagos time, whatever time zone the staff member’s device uses', () => {
  expect(prettyDateTime(Date.UTC(2026, 11, 9, 8, 40))).toBe('9 Dec 2026, 09:40 (Lagos)');
  expect(prettyDateTime(Date.UTC(2026, 11, 9, 23, 30))).toBe('10 Dec 2026, 00:30 (Lagos)'); // past midnight in Lagos, and never "24:30"
  expect(prettyDateTime(Date.UTC(2027, 5, 1, 12, 0))).toBe('1 Jun 2027, 13:00 (Lagos)'); // Lagos has no daylight saving
});
