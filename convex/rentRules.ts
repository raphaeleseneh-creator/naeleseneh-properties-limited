import { ConvexError } from 'convex/values';

// Pure validation and date rules for Rent Management. No database or provider
// access lives here, so the same code is used by the server, the scheduled jobs
// and the staff screens.
//
// Validation failures are ConvexErrors: on a production deployment Convex hides
// the message of an ordinary Error from the browser, and staff must be able to
// read why a save was refused.
export function fail(message: string): never {
  throw new ConvexError(message);
}

export function dateOnly(value: string, label = 'Date') {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(Date.parse(value + 'T00:00:00Z')) ||
    new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) !== value ||
    value < '2000-01-01' ||
    value > '2200-12-31'
  ) {
    fail(`${label} must be a valid date in YYYY-MM-DD format (2000–2200)`);
  }
  return value;
}

/** A date that may be left blank. */
export function optionalDate(value: string, label: string) {
  const result = value.trim();
  return result ? dateOnly(result, label) : '';
}

export function addDays(date: string, days: number) {
  return new Date(Date.parse(date + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10);
}

/** Today's date and the time of day in Lagos. Lagos is UTC+1 all year (no daylight saving). */
export function lagosNow(now = Date.now()) {
  const iso = new Date(now + 3600000).toISOString();
  return { today: iso.slice(0, 10), time: iso.slice(11, 16) };
}

export type ReminderStage = 'month' | '14days' | '7days';
export const reminderStages: ReminderStage[] = ['month', '14days', '7days'];
export const reminderStageLabel: Record<ReminderStage, string> = {
  month: 'One calendar month before',
  '14days': '14 days before',
  '7days': '7 days before',
};

/**
 * The three days on which a rent due date is reminded. The first is the same
 * day of the previous month, or that month's last day when it has no such day
 * (due 31 March is reminded on 28 February, or 29 in a leap year).
 */
export function reminderDates(due: string): Record<ReminderStage, string> {
  dateOnly(due);
  const [y, m, d] = due.split('-').map(Number);
  const previousMonthLastDay = new Date(Date.UTC(y, m - 1, 0)).getUTCDate();
  return {
    month: new Date(Date.UTC(y, m - 2, Math.min(d, previousMonthLastDay))).toISOString().slice(0, 10),
    '14days': new Date(Date.UTC(y, m - 1, d - 14)).toISOString().slice(0, 10),
    '7days': new Date(Date.UTC(y, m - 1, d - 7)).toISOString().slice(0, 10),
  };
}

/** Names that differ only in capital letters or spacing are the same name. */
export const normalizeName = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase();

export function required(value: string, label: string, max = 200) {
  const result = value.trim();
  if (!result || result.length > max) fail(`${label} is required (maximum ${max} characters)`);
  return result;
}

export function email(value: string, optional = false) {
  const result = value.trim().toLowerCase();
  if (optional && !result) return '';
  if (result.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result)) fail('Enter a valid email address');
  return result;
}

/**
 * International format only, because WhatsApp delivery needs the country code.
 * Two common Nigerian spellings are converted rather than refused:
 * 08033443794 and 2348033443794 both become +2348033443794.
 */
export function phone(value: string, optional = false) {
  let result = value.replace(/[\s().-]/g, '');
  if (optional && !result) return '';
  if (/^0\d{10}$/.test(result)) result = `+234${result.slice(1)}`;
  else if (/^234\d{10}$/.test(result)) result = `+${result}`;
  if (!/^\+[1-9]\d{7,14}$/.test(result)) fail('Use an international phone number, such as +2348033443794');
  return result;
}

export function amount(value: number) {
  if (!Number.isFinite(value) || value <= 0 || value > 1e12 || Math.abs(value * 100 - Math.round(value * 100)) > 0.001) {
    fail('Enter a positive rent/payment amount with at most two decimal places');
  }
  return value;
}

/** Reads a rent amount typed into a spreadsheet: allows ₦, NGN, spaces and thousands separators. */
export function sheetAmount(value: string) {
  const cleaned = value.replace(/₦|NGN/gi, '').replace(/[\s,]/g, '');
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) fail('Rent amount must be a plain number such as 1500000 or 1,500,000.00');
  return amount(Number(cleaned));
}

const PAID = new Set(['paid', 'settled']);
const UNPAID = new Set(['unpaid', 'pending', 'due', 'overdue', 'outstanding', 'not paid']);
/** The spreadsheet only ever says whether rent is paid; anything it does not clearly say is refused. */
export function sheetPaymentStatus(value: string): 'paid' | 'unpaid' {
  const status = value.trim().toLowerCase();
  if (PAID.has(status)) return 'paid';
  if (UNPAID.has(status)) return 'unpaid';
  return fail(`Payment status "${value.trim().slice(0, 40)}" is not recognised. Use Paid or Unpaid.`);
}

export const templateFields = ['tenantName', 'property', 'rentAmount', 'dueDate'] as const;
const fieldPattern = /\{\{(tenantName|property|rentAmount|dueDate)\}\}/g;

export function validateTemplate(text: string) {
  if (!text.trim() || text.length > 4000) fail('Message templates are required (maximum 4,000 characters)');
  const stripped = text.replace(fieldPattern, '');
  if (stripped.includes('{{') || stripped.includes('}}')) fail('Supported template fields: tenantName, property, rentAmount, dueDate');
}

export function renderTemplate(text: string, fields: Record<string, string>) {
  return text.replace(fieldPattern, (_, key: string) => fields[key]);
}
