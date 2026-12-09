import { ConvexError, v } from 'convex/values';
import { internalMutation } from './_generated/server';
import type { Id } from './_generated/dataModel';
import {
  dateOnly, email, fail, normalizeName, optionalDate, phone, required, sheetAmount, sheetPaymentStatus,
} from './rentRules';

// Google Sheets import rules (see docs/RENT_MANAGEMENT.md, "How conflicts are handled").
//
//  * The sheet is read-only input. The app never writes to it.
//  * Landlords and tenants are matched by the stable ID columns, never by name,
//    so a re-sync updates a record instead of duplicating it.
//  * Records nobody has edited in the app follow the sheet.
//  * Records edited in the app are never overwritten. A row that disagrees with
//    them is held back whole and reported for review.
//  * Payments belong to the app. The sheet can never record one, and never
//    changes a rental period that is paid or was set in the app.

export const rowFields = {
  landlordId: v.string(), landlordName: v.string(), tenantId: v.string(), tenantName: v.string(),
  email: v.string(), whatsapp: v.string(), property: v.string(), amount: v.string(),
  dueDate: v.string(), startDate: v.string(), endDate: v.string(), paymentStatus: v.string(),
};

const STALE_AFTER = 10 * 60000;

export const begin = internalMutation({ args: { scheduled: v.boolean(), token: v.string() }, handler: async (ctx, { scheduled, token }) => {
  const settings = await ctx.db.query('rentSettings').first();
  if (!settings || (scheduled && !settings.syncEnabled)) {
    if (scheduled) return { kind: 'disabled' as const };
    return fail('Save the Google Sheet details in Settings first.');
  }
  if (!settings.sheetId) return fail('Enter the Google Spreadsheet ID in Settings first.');
  if (settings.syncRunningAt && Date.now() - settings.syncRunningAt < STALE_AFTER) return { kind: 'busy' as const };
  await ctx.db.patch(settings._id, { syncRunningAt: Date.now(), syncToken: token, syncError: undefined });
  return { kind: 'run' as const, sheetId: settings.sheetId, sheetRange: settings.sheetRange, columnMapping: settings.columnMapping };
} });

// One review item per row and problem. Once staff acknowledge it, it stays
// closed until that row of the sheet changes.
export const issue = internalMutation({ args: { token: v.string(), rowNumber: v.number(), message: v.string(), rowHash: v.string() }, handler: async (ctx, args) => {
  const settings = await ctx.db.query('rentSettings').first();
  if (!settings || settings.syncToken !== args.token) return;
  const key = `${settings.sheetId}:${args.rowNumber}:${args.message}`;
  const known = await ctx.db.query('rentSyncIssues').withIndex('by_key_status', q => q.eq('key', key)).take(50);
  if (known.some(item => item.status === 'open' || item.rowHash === args.rowHash)) return;
  await ctx.db.insert('rentSyncIssues', { rowNumber: args.rowNumber, message: args.message.slice(0, 1000), sheetId: settings.sheetId, key, rowHash: args.rowHash, status: 'open', createdAt: Date.now() });
} });

export type RowOutcome = {
  outcome: 'created' | 'updated' | 'unchanged' | 'invalid' | 'conflict';
  message?: string;
  /** The sheet marks the rent paid, so no rental period was created (payments are recorded in the app). */
  periodSkipped?: boolean;
};

export function validateRow(row: Record<keyof typeof rowFields, string>) {
  const startDate = optionalDate(row.startDate, 'Tenancy start');
  const endDate = optionalDate(row.endDate, 'Tenancy end');
  if (startDate && endDate && endDate < startDate) fail('Tenancy end is before its start');
  return {
    landlordId: required(row.landlordId, 'Landlord ID', 100),
    tenantId: required(row.tenantId, 'Tenant ID', 100),
    landlordName: required(row.landlordName, 'Landlord name'),
    name: required(row.tenantName, 'Tenant name'),
    email: email(row.email),
    whatsapp: phone(row.whatsapp),
    property: required(row.property, 'Property/address', 500),
    dueDate: dateOnly(row.dueDate, 'Due date'),
    startDate,
    endDate,
    rentAmount: sheetAmount(row.amount),
    status: sheetPaymentStatus(row.paymentStatus),
  };
}

export const importRow = internalMutation({ args: { token: v.string(), row: v.object(rowFields) }, handler: async (ctx, { token, row }): Promise<RowOutcome> => {
  const settings = await ctx.db.query('rentSettings').first();
  if (!settings || settings.syncToken !== token) fail('Sync settings changed while it was running. Run the sync again.');

  let clean: ReturnType<typeof validateRow>;
  try { clean = validateRow(row); }
  catch (error) {
    if (error instanceof ConvexError && typeof error.data === 'string') return { outcome: 'invalid', message: error.data };
    throw error;
  }
  const conflict = (message: string): RowOutcome => ({ outcome: 'conflict', message: `Conflict: ${message} Nothing from this row was applied.` });

  const landlord = await ctx.db.query('rentLandlords').withIndex('by_external', q => q.eq('externalKey', clean.landlordId)).unique();
  const tenant = await ctx.db.query('rentTenants').withIndex('by_external', q => q.eq('externalKey', clean.tenantId)).unique();
  const hash = JSON.stringify(clean);
  if (tenant?.sheetHash === hash) return { outcome: 'unchanged' };

  // 1. Anything edited, archived or entered in the app wins.
  if (landlord?.archived) return conflict('this landlord is archived in the app.');
  if (tenant?.archived) return conflict('this tenant is archived in the app.');
  if (landlord?.localModified && normalizeName(landlord.name) !== normalizeName(clean.landlordName)) return conflict('the landlord name was changed in the app and differs from the sheet.');
  if (tenant?.localModified) {
    const differing = ([
      ['name', tenant.name !== clean.name],
      ['email', tenant.email !== clean.email],
      ['WhatsApp number', tenant.whatsapp !== clean.whatsapp],
      ['property', tenant.property !== clean.property],
      ['tenancy start', Boolean(clean.startDate) && tenant.startDate !== clean.startDate],
      ['tenancy end', Boolean(clean.endDate) && tenant.endDate !== clean.endDate],
      ['landlord', !landlord || tenant.landlordId !== landlord._id],
    ] as const).filter(([, differs]) => differs).map(([field]) => field);
    if (differing.length) return conflict(`this tenant was edited in the app and the sheet's ${differing.join(', ')} differ. The app values were kept; make the two match to clear this.`);
  }
  if (!tenant) {
    // A tenant typed into the app has no sheet ID, so it cannot be matched. Importing it too would double every reminder.
    const sameEmail = await ctx.db.query('rentTenants').withIndex('by_email', q => q.eq('email', clean.email)).take(50);
    if (sameEmail.some(t => !t.externalKey && !t.archived && t.property.trim().toLowerCase() === clean.property.toLowerCase())) {
      return conflict('a tenant with this email and property was already added in the app, so importing it would create a duplicate. Archive the app record (or remove this row) and sync again.');
    }
  }

  // 2. Payments and rental periods belong to the app.
  const period = tenant
    ? await ctx.db.query('rentPeriods').withIndex('by_tenant_due', q => q.eq('tenantId', tenant._id).eq('dueDate', clean.dueDate)).unique()
    : null;
  if (period) {
    if (clean.status === 'paid' && period.status !== 'paid') return conflict('the sheet marks this rent paid, but no payment is recorded in the app. Record it in Rent Payments; the sheet cannot mark rent paid.');
    if ((period.status === 'paid' || period.localModified) && period.amount !== clean.rentAmount) return conflict(`the rent for ${clean.dueDate} was set in the app and differs from the sheet. The app amount was kept.`);
  } else if (tenant && clean.status === 'unpaid') {
    // A new due date is the next rent cycle only if nothing else is still owed; otherwise it is ambiguous.
    const open = await ctx.db.query('rentPeriods').withIndex('by_tenant_due', q => q.eq('tenantId', tenant._id)).filter(q => q.eq(q.field('status'), 'unpaid')).first();
    if (open) return conflict(`the sheet shows rent due ${clean.dueDate}, but ${open.dueDate} is still unpaid in the app. Edit or settle that rental period in the app first.`);
  }

  // 3. Nothing conflicts: apply the row.
  const now = Date.now();
  const landlordId = landlord?._id ?? await ctx.db.insert('rentLandlords', { name: clean.landlordName, email: '', phone: '', notes: '', archived: false, updatedAt: now, externalKey: clean.landlordId });
  if (landlord && normalizeName(landlord.name) !== normalizeName(clean.landlordName)) await ctx.db.patch(landlord._id, { name: clean.landlordName, updatedAt: now });
  const fields = { name: clean.name, email: clean.email, whatsapp: clean.whatsapp, property: clean.property, landlordId, sheetHash: hash, updatedAt: now };
  let tenantId: Id<'rentTenants'>;
  if (tenant) {
    // A blank optional date in the sheet means "no information", not "clear it".
    await ctx.db.patch(tenant._id, { ...fields, ...(clean.startDate ? { startDate: clean.startDate } : {}), ...(clean.endDate ? { endDate: clean.endDate } : {}) });
    tenantId = tenant._id;
  } else {
    tenantId = await ctx.db.insert('rentTenants', { ...fields, startDate: clean.startDate, endDate: clean.endDate, notes: '', archived: false, externalKey: clean.tenantId });
  }
  let periodSkipped = false;
  if (clean.status === 'unpaid') {
    if (!period) await ctx.db.insert('rentPeriods', { tenantId, dueDate: clean.dueDate, amount: clean.rentAmount, status: 'unpaid', updatedAt: now });
    else if (period.status === 'unpaid' && !period.localModified && period.amount !== clean.rentAmount) await ctx.db.patch(period._id, { amount: clean.rentAmount, updatedAt: now });
  } else if (!period) periodSkipped = true;
  return { outcome: tenant ? 'updated' : 'created', periodSkipped };
} });

export const finish = internalMutation({ args: { token: v.string(), error: v.optional(v.string()), summary: v.optional(v.string()) }, handler: async (ctx, { token, error, summary }) => {
  const settings = await ctx.db.query('rentSettings').first();
  if (!settings || settings.syncToken !== token) return;
  // lastSyncedAt only moves when the sheet was actually read and processed.
  await ctx.db.patch(settings._id, {
    syncRunningAt: undefined, syncToken: undefined, syncError: error,
    lastSyncedAt: error ? settings.lastSyncedAt : Date.now(),
    syncSummary: error ? settings.syncSummary : summary,
  });
} });
