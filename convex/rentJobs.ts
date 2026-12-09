import { v } from 'convex/values';
import { internalMutation } from './_generated/server';
import { internal } from './_generated/api';
import { lagosNow, reminderDates } from './rentRules';

export const scan = internalMutation({ args: { cursor: v.optional(v.string()), scanDate: v.optional(v.string()) }, handler: async (ctx, args) => {
  const settings = await ctx.db.query('rentSettings').first();
  const { today, time } = lagosNow();
  if (!settings?.remindersEnabled || time < settings.sendTime || (args.scanDate && args.scanDate !== today)) return;
  const horizon = new Date(Date.parse(today) + 32 * 86400000).toISOString().slice(0, 10);
  const page = await ctx.db.query('rentPeriods').withIndex('by_status_due', q => q.eq('status', 'unpaid').gte('dueDate', today).lte('dueDate', horizon))
    .paginate({ cursor: args.cursor ?? null, numItems: 100 });
  for (const period of page.page) {
    const tenant = await ctx.db.get(period.tenantId);
    if (!tenant || tenant.archived) continue;
    const landlord = await ctx.db.get(tenant.landlordId);
    if (!landlord || landlord.archived) continue;
    for (const [stage, scheduledDate] of Object.entries(reminderDates(period.dueDate))) {
      if (scheduledDate !== today) continue;
      for (const channel of ['email', 'whatsapp', 'office']) {
        const exists = await ctx.db.query('rentReminders').withIndex('by_period_stage_channel', q => q.eq('periodId', period._id).eq('stage', stage).eq('channel', channel)).unique();
        if (exists) continue;
        const id = await ctx.db.insert('rentReminders', { periodId: period._id, stage, channel, scheduledDate, status: 'queued', attempt: 0, updatedAt: Date.now() });
        await ctx.scheduler.runAfter(0, internal.rentIntegrations.deliver, { id });
      }
    }
  }
  if (!page.isDone) await ctx.scheduler.runAfter(0, internal.rentJobs.scan, { cursor: page.continueCursor, scanDate: today });
} });

// A single transaction claims a send. Never automatically retry an ambiguous send.
export const claim = internalMutation({ args: { id: v.id('rentReminders') }, handler: async (ctx, { id }) => {
  const reminder = await ctx.db.get(id);
  if (!reminder || reminder.status !== 'queued') return null;
  const period = await ctx.db.get(reminder.periodId);
  const tenant = period && await ctx.db.get(period.tenantId);
  const landlord = tenant && await ctx.db.get(tenant.landlordId);
  const settings = await ctx.db.query('rentSettings').first();
  if (!period || period.status === 'paid' || !tenant || tenant.archived || !landlord || landlord.archived || !settings?.remindersEnabled ||
      reminder.scheduledDate !== lagosNow().today || !Object.values(reminderDates(period.dueDate)).includes(reminder.scheduledDate)) {
    await ctx.db.patch(id, { status: 'cancelled', error: 'Paid, archived, disabled or no longer scheduled for today', updatedAt: Date.now() });
    return null;
  }
  const attempt = reminder.attempt + 1;
  const attemptedAt = Date.now();
  await ctx.db.patch(id, { status: 'sending', attempt, attemptedAt, updatedAt: attemptedAt, error: undefined });
  const attemptId = await ctx.db.insert('rentReminderAttempts', { reminderId: id, attempt, status: 'sending', attemptedAt });
  return { reminder, period, tenant, settings, attemptId };
} });
export const finish = internalMutation({ args: { id: v.id('rentReminders'), attemptId: v.id('rentReminderAttempts'), status: v.union(v.literal('accepted'), v.literal('failed'), v.literal('unknown'), v.literal('not_configured')), error: v.optional(v.string()), providerId: v.optional(v.string()) }, handler: async (ctx, args) => {
  const reminder = await ctx.db.get(args.id);
  const attempt = await ctx.db.get(args.attemptId);
  if (!reminder || !attempt || attempt.reminderId !== args.id || attempt.attempt !== reminder.attempt) return;
  const patch = { status: args.status, error: args.error, providerId: args.providerId };
  await ctx.db.patch(args.id, { ...patch, updatedAt: Date.now() });
  await ctx.db.patch(args.attemptId, { ...patch, completedAt: Date.now() });
} });
export const recover = internalMutation({ args: {}, handler: async (ctx) => {
  const stale = await ctx.db.query('rentReminders').withIndex('by_status', q => q.eq('status', 'sending')).take(100);
  for (const reminder of stale) if (Date.now() - reminder.updatedAt > 15 * 60000) {
    await ctx.db.patch(reminder._id, { status: 'unknown', error: 'Send did not finish. Check provider logs before any manual follow-up.', updatedAt: Date.now() });
    const attempt = await ctx.db.query('rentReminderAttempts').withIndex('by_reminder', q => q.eq('reminderId', reminder._id)).order('desc').first();
    if (attempt) await ctx.db.patch(attempt._id, { status: 'unknown', completedAt: Date.now(), error: 'Worker interrupted; delivery outcome unknown' });
  }
} });
