import { v } from 'convex/values';
import { query, mutation, internalQuery } from './_generated/server';
import { internal } from './_generated/api';
import { requireStaff } from './lib';
import { settingsFields } from './rentModel';
import { integrationStatus } from './rentProviders';
import {
  amount, dateOnly, email, fail, lagosNow, optionalDate, phone, required, validateTemplate,
} from './rentRules';
import type { MutationCtx } from './_generated/server';
import type { Id } from './_generated/dataModel';

// Rent Management is staff-only. Every public function below starts with
// requireStaff(), which reads the signed-in user's role and approval from the
// database. Nothing here is reachable by visitors, realtors or buyers.

/** Used by the Google Sheets action to confirm the caller is approved staff. */
export const authorize = internalQuery({ args: {}, handler: async (ctx) => { await requireStaff(ctx); return true; } });

export const workspace = query({ args: {}, handler: async (ctx) => {
  await requireStaff(ctx);
  const [landlords, tenants, periods, payments, reminders, syncIssues, settings] = await Promise.all([
    ctx.db.query('rentLandlords').take(1001), ctx.db.query('rentTenants').take(1001),
    ctx.db.query('rentPeriods').order('desc').take(2001), ctx.db.query('rentPayments').order('desc').take(1001),
    ctx.db.query('rentReminders').order('desc').take(501), ctx.db.query('rentSyncIssues').order('desc').take(501),
    ctx.db.query('rentSettings').first(),
  ]);
  // The sheet snapshot and the sync lock are internal bookkeeping: keep them off the wire.
  const publicTenants = tenants.map(({ sheetHash: _snapshot, ...tenant }) => tenant);
  const publicSettings = settings && (({ syncToken: _lock, updatedBy: _by, ...rest }) => rest)(settings);
  return {
    landlords, tenants: publicTenants, periods, payments, reminders, syncIssues, settings: publicSettings, today: lagosNow().today,
    truncated: landlords.length > 1000 || tenants.length > 1000 || periods.length > 2000 || payments.length > 1000 || reminders.length > 500 || syncIssues.length > 500,
    integrations: integrationStatus(),
  };
} });

export const reminderAttempts = query({ args: { id: v.id('rentReminders') }, handler: async (ctx, { id }) => {
  await requireStaff(ctx);
  return ctx.db.query('rentReminderAttempts').withIndex('by_reminder', q => q.eq('reminderId', id)).order('desc').take(100);
} });

export const saveLandlord = mutation({ args: { id: v.optional(v.id('rentLandlords')), name: v.string(), email: v.string(), phone: v.string(), notes: v.string() }, handler: async (ctx, args) => {
  await requireStaff(ctx);
  const data = { name: required(args.name, 'Landlord name'), email: email(args.email, true), phone: phone(args.phone, true), notes: args.notes.trim().slice(0, 4000), updatedAt: Date.now(), localModified: true };
  if (args.id) { if (!await ctx.db.get(args.id)) fail('Landlord not found'); await ctx.db.patch(args.id, data); return args.id; }
  return ctx.db.insert('rentLandlords', { ...data, archived: false });
} });

export const archiveLandlord = mutation({ args: { id: v.id('rentLandlords'), archived: v.boolean() }, handler: async (ctx, { id, archived }) => {
  await requireStaff(ctx);
  if (!await ctx.db.get(id)) fail('Landlord not found');
  if (archived && (await ctx.db.query('rentTenants').withIndex('by_landlord', q => q.eq('landlordId', id)).filter(q => q.eq(q.field('archived'), false)).first())) fail('Archive or move this landlord’s active tenants first');
  await ctx.db.patch(id, { archived, updatedAt: Date.now(), localModified: true });
} });

export const saveTenant = mutation({ args: {
  id: v.optional(v.id('rentTenants')), name: v.string(), email: v.string(), whatsapp: v.string(), property: v.string(),
  landlordId: v.id('rentLandlords'), startDate: v.string(), endDate: v.string(), notes: v.string(),
  // Only when creating: the first rent due, saved in the same step so a tenant is never left without a rent record.
  firstDueDate: v.optional(v.string()), firstAmount: v.optional(v.number()),
}, handler: async (ctx, args) => {
  await requireStaff(ctx);
  const landlord = await ctx.db.get(args.landlordId);
  if (!landlord || landlord.archived) fail('Choose an active landlord');
  const startDate = optionalDate(args.startDate, 'Tenancy start');
  const endDate = optionalDate(args.endDate, 'Tenancy end');
  if (startDate && endDate && endDate < startDate) fail('Tenancy end must be on or after its start');
  const data = {
    name: required(args.name, 'Tenant name'), email: email(args.email), whatsapp: phone(args.whatsapp),
    property: required(args.property, 'Property/address', 500), landlordId: args.landlordId, startDate, endDate,
    notes: args.notes.trim().slice(0, 4000), updatedAt: Date.now(), localModified: true,
  };
  if (args.id) {
    if (args.firstDueDate !== undefined || args.firstAmount !== undefined) fail('The first rent can only be set when a tenant is created. Use Add next rental period afterwards.');
    if (!await ctx.db.get(args.id)) fail('Tenant not found');
    await ctx.db.patch(args.id, data);
    return args.id;
  }
  if ((args.firstDueDate === undefined) !== (args.firstAmount === undefined)) fail('Enter both the first rent due date and the first rent amount');
  const first = args.firstDueDate !== undefined && args.firstAmount !== undefined
    ? { dueDate: dateOnly(args.firstDueDate, 'First rent due date'), amount: amount(args.firstAmount) } : null;
  // Refuse a second record for the same person and property, which would double every reminder.
  const sameEmail = await ctx.db.query('rentTenants').withIndex('by_email', q => q.eq('email', data.email)).take(50);
  if (sameEmail.some(t => !t.archived && t.property.trim().toLowerCase() === data.property.toLowerCase())) {
    fail('A tenant with this email address and property already exists. Edit that record instead.');
  }
  const id = await ctx.db.insert('rentTenants', { ...data, archived: false });
  if (first) await ctx.db.insert('rentPeriods', { tenantId: id, dueDate: first.dueDate, amount: first.amount, status: 'unpaid', updatedAt: Date.now(), localModified: true });
  return id;
} });

export const archiveTenant = mutation({ args: { id: v.id('rentTenants'), archived: v.boolean() }, handler: async (ctx, { id, archived }) => {
  await requireStaff(ctx);
  const tenant = await ctx.db.get(id);
  if (!tenant) fail('Tenant not found');
  const landlord = await ctx.db.get(tenant.landlordId);
  if (!archived && (!landlord || landlord.archived)) fail('Restore the landlord first');
  await ctx.db.patch(id, { archived, updatedAt: Date.now(), localModified: true });
} });

// Paying a period stops the reminders that have not gone out yet. Reminders that
// were already attempted keep their recorded outcome: that history is the audit trail.
async function cancelQueuedReminders(ctx: MutationCtx, periodId: Id<'rentPeriods'>) {
  const records = await ctx.db.query('rentReminders').withIndex('by_period_stage_channel', q => q.eq('periodId', periodId)).collect();
  for (const record of records) if (record.status === 'queued') {
    await ctx.db.patch(record._id, { status: 'cancelled', error: 'Rent was paid before this reminder was sent.', updatedAt: Date.now() });
  }
}

export const savePeriod = mutation({ args: { id: v.optional(v.id('rentPeriods')), tenantId: v.id('rentTenants'), dueDate: v.string(), amount: v.number() }, handler: async (ctx, args) => {
  await requireStaff(ctx);
  const tenant = await ctx.db.get(args.tenantId);
  if (!tenant || tenant.archived) fail('Choose an active tenant');
  dateOnly(args.dueDate, 'Rent due date'); amount(args.amount);
  const duplicate = await ctx.db.query('rentPeriods').withIndex('by_tenant_due', q => q.eq('tenantId', args.tenantId).eq('dueDate', args.dueDate)).unique();
  if (duplicate && duplicate._id !== args.id) fail('This tenant already has a rental period with this due date');
  if (args.id) {
    const old = await ctx.db.get(args.id);
    if (!old || old.tenantId !== args.tenantId) fail('Rental period not found');
    if (old.status === 'paid') fail('Paid periods are immutable. Add the next rental period instead.');
    if (old.dueDate !== args.dueDate) {
      const attempts = await ctx.db.query('rentReminders').withIndex('by_period_stage_channel', q => q.eq('periodId', args.id!)).collect();
      if (attempts.length) fail('Reminders already exist for this due date. Contact the office to review this period before changing its schedule.');
    }
    await ctx.db.patch(args.id, { dueDate: args.dueDate, amount: args.amount, updatedAt: Date.now(), localModified: true });
    return args.id;
  }
  return ctx.db.insert('rentPeriods', { tenantId: args.tenantId, dueDate: args.dueDate, amount: args.amount, status: 'unpaid', updatedAt: Date.now(), localModified: true });
} });

export const markPaid = mutation({ args: { periodId: v.id('rentPeriods'), amount: v.number(), paymentDate: v.string() }, handler: async (ctx, args) => {
  const staff = await requireStaff(ctx);
  const period = await ctx.db.get(args.periodId);
  if (!period) fail('Rental period not found');
  if (period.status === 'paid') fail('This rental period is already paid');
  amount(args.amount); dateOnly(args.paymentDate, 'Payment date');
  if (args.paymentDate > lagosNow().today) fail('Payment date cannot be in the future');
  await ctx.db.insert('rentPayments', { periodId: period._id, amount: args.amount, paymentDate: args.paymentDate, tenantId: period.tenantId, recordedBy: staff._id });
  await ctx.db.patch(period._id, { status: 'paid', updatedAt: Date.now(), localModified: true });
  await cancelQueuedReminders(ctx, period._id);
} });

// Start and end dates are optional columns: a sheet without them still imports.
const optionalColumns = ['startDate', 'endDate'];
export const saveSettings = mutation({ args: settingsFields, handler: async (ctx, args) => {
  const staff = await requireStaff(ctx);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(args.sendTime)) fail('Send time must be HH:MM in Africa/Lagos');
  email(args.officeEmail, !args.remindersEnabled);
  for (const text of [args.emailSubject, args.emailBody, args.officeSubject, args.officeBody]) validateTemplate(text);
  if (/[\r\n]/.test(args.emailSubject + args.officeSubject)) fail('Subjects must be a single line');
  if (args.whatsappTemplate && !/^[a-z0-9_]{1,512}$/.test(args.whatsappTemplate)) fail('Enter a valid approved WhatsApp template name');
  if (!/^[a-z]{2,3}(?:_[A-Z]{2})?$/.test(args.whatsappLanguage)) fail('Use a WhatsApp language code such as en or en_US');
  if (args.sheetId && !/^[\w-]{20,150}$/.test(args.sheetId)) fail('Enter the spreadsheet ID, not its URL');
  if (!/^[^!\r\n]{1,100}!A1:[A-Z]{1,2}[1-9]\d{0,3}$/.test(args.sheetRange) || Number(args.sheetRange.match(/\d+$/)?.[0]) > 1001) fail('Use a range such as Rent!A1:Z1000, with at most 1,000 data rows');
  const mapping = Object.entries(args.columnMapping).map(([field, header]) => [field, header.trim()] as const);
  if (mapping.some(([field, header]) => (!header && !optionalColumns.includes(field)) || header.length > 100)) fail('Name the sheet column for every field except the tenancy dates, which are optional');
  const named = mapping.map(([, header]) => header).filter(Boolean);
  if (new Set(named).size !== named.length) fail('Each field needs its own column header; two fields cannot share one');
  if (args.syncEnabled && !args.sheetId) fail('Set a Google Sheet ID before enabling sync');
  const old = await ctx.db.query('rentSettings').first();
  if (old?.syncRunningAt && Date.now() - old.syncRunningAt < 10 * 60000) fail('Wait for the running sync before changing settings');
  const columnMapping = Object.fromEntries(mapping) as typeof args.columnMapping;
  const data = { ...args, columnMapping, officeEmail: args.officeEmail.trim().toLowerCase(), updatedAt: Date.now(), updatedBy: staff._id };
  if (old) await ctx.db.patch(old._id, data); else await ctx.db.insert('rentSettings', data);
} });

export const resolveSyncIssue = mutation({ args: { id: v.id('rentSyncIssues') }, handler: async (ctx, { id }) => {
  await requireStaff(ctx);
  if (!await ctx.db.get(id)) fail('Issue not found');
  await ctx.db.patch(id, { status: 'resolved' });
} });

export const retryReminder = mutation({ args: { id: v.id('rentReminders') }, handler: async (ctx, { id }) => {
  await requireStaff(ctx);
  const reminder = await ctx.db.get(id);
  if (!reminder || !['failed', 'not_configured'].includes(reminder.status)) fail('Only definitely failed or unconfigured reminders can be retried. Check provider records for unknown outcomes.');
  const period = await ctx.db.get(reminder.periodId);
  const tenant = period && await ctx.db.get(period.tenantId);
  if (!period || period.status === 'paid' || !tenant || tenant.archived) fail('This rental period is paid or inactive');
  if (reminder.scheduledDate !== lagosNow().today) fail('Only today’s reminders can be retried; older messages may no longer be appropriate');
  await ctx.db.patch(id, { status: 'queued', updatedAt: Date.now(), error: undefined });
  await ctx.scheduler.runAfter(0, internal.rentIntegrations.deliver, { id });
} });
