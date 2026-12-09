"use node";
import { createSign, randomUUID } from 'node:crypto';
import { v } from 'convex/values';
import { action, internalAction } from './_generated/server';
import type { ActionCtx } from './_generated/server';
import { internal } from './_generated/api';
import { emailConfig, sheetsConfig, whatsappConfig } from './rentProviders';
import { normalizeName, renderTemplate } from './rentRules';

// Provider calls for Rent Management: reminder email (Resend), reminder WhatsApp
// (official WhatsApp Business Platform / Cloud API) and the Google Sheets import.
// Credentials come only from the deployment's environment variables
// (see rentProviders.ts). When one is missing, nothing is sent and the
// reminder is recorded as "not_configured".

const TIMEOUT = 20000;

export const deliver = internalAction({ args: { id: v.id('rentReminders') }, handler: async (ctx, { id }): Promise<void> => {
  // claim() is one transaction: only the first caller gets the reminder, so a
  // repeated run can never send it twice. Paid, archived or stale reminders are cancelled there.
  const data = await ctx.runMutation(internal.rentJobs.claim, { id });
  if (!data) return;
  const { tenant, period, settings, reminder, attemptId } = data;
  const fields = {
    tenantName: tenant.name, property: tenant.property, dueDate: period.dueDate,
    rentAmount: `NGN ${period.amount.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
  };
  const channel = reminder.channel;
  const finish = (status: 'accepted' | 'failed' | 'unknown' | 'not_configured', extra: { error?: string; providerId?: string } = {}) =>
    ctx.runMutation(internal.rentJobs.finish, { id, attemptId, status, ...extra });

  const whatsapp = channel === 'whatsapp' ? whatsappConfig() : null;
  const mail = channel === 'whatsapp' ? null : emailConfig();
  if (channel === 'whatsapp' && (!whatsapp || !settings.whatsappTemplate)) {
    await finish('not_configured', { error: 'WhatsApp is not configured (provider credentials or the approved template name are missing). Nothing was sent.' });
    return;
  }
  if (channel !== 'whatsapp' && !mail) {
    await finish('not_configured', { error: 'Email is not configured (a verified sender address and Resend key are needed). Nothing was sent.' });
    return;
  }
  if (channel === 'office' && !settings.officeEmail) {
    await finish('not_configured', { error: 'The office notification email address is not set in Settings. Nothing was sent.' });
    return;
  }

  try {
    let response: Response;
    if (whatsapp) {
      response = await fetch(`https://graph.facebook.com/${whatsapp.version}/${whatsapp.phoneId}/messages`, {
        method: 'POST', signal: AbortSignal.timeout(TIMEOUT),
        headers: { Authorization: `Bearer ${whatsapp.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messaging_product: 'whatsapp', to: tenant.whatsapp.replace('+', ''), type: 'template',
          template: {
            name: settings.whatsappTemplate, language: { code: settings.whatsappLanguage },
            components: [{ type: 'body', parameters: ['tenantName', 'property', 'rentAmount', 'dueDate'].map(key => ({ type: 'text', text: fields[key as keyof typeof fields] })) }],
          },
        }),
      });
    } else {
      const office = channel === 'office';
      response = await fetch('https://api.resend.com/emails', {
        method: 'POST', signal: AbortSignal.timeout(TIMEOUT),
        headers: { Authorization: `Bearer ${mail!.apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': `rent-${id}-${reminder.attempt + 1}` },
        body: JSON.stringify({
          from: mail!.from, to: [office ? settings.officeEmail : tenant.email],
          subject: renderTemplate(office ? settings.officeSubject : settings.emailSubject, fields),
          text: renderTemplate(office ? settings.officeBody : settings.emailBody, fields),
        }),
      });
    }
    // Provider errors can contain private data: keep only the status code.
    if (!response.ok) {
      // A 5xx or timeout may still have delivered; never resend those automatically.
      await finish(response.status >= 500 || response.status === 408 ? 'unknown' : 'failed', { error: `Provider answered HTTP ${response.status}. Check the provider dashboard; the response body is not stored.` });
      return;
    }
    const payload = await response.json();
    const providerId = whatsapp ? payload.messages?.[0]?.id : payload.id;
    if (typeof providerId === 'string' && providerId) await finish('accepted', { providerId });
    else await finish('unknown', { error: 'The provider accepted the request but returned no message ID. Check the provider dashboard before resending.' });
  } catch {
    await finish('unknown', { error: 'The request was interrupted or the answer was unreadable. Delivery is unknown; check the provider dashboard before resending.' });
  }
} });

// ---------------------------------------------------------------- Google Sheets

/** An error whose message is safe and useful to show to staff. */
class SyncFailure extends Error {}

async function googleToken(): Promise<string> {
  const config = sheetsConfig();
  if (!config) throw new SyncFailure('Google Sheets is not configured: add the service account email and private key to the backend environment (see docs/RENT_MANAGEMENT.md).');
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const signingInput = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({ iss: config.account, scope: 'https://www.googleapis.com/auth/spreadsheets.readonly', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
  let signature: string;
  try { signature = createSign('RSA-SHA256').update(signingInput).sign(config.privateKey, 'base64url'); }
  catch { throw new SyncFailure('The Google service account private key is not valid. Paste the whole key from the JSON file into RENT_GOOGLE_PRIVATE_KEY.'); }
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', signal: AbortSignal.timeout(TIMEOUT), headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${signingInput}.${signature}` }),
  });
  if (!response.ok) throw new SyncFailure(`Google refused the service account (HTTP ${response.status}). Check RENT_GOOGLE_SERVICE_ACCOUNT_EMAIL and RENT_GOOGLE_PRIVATE_KEY.`);
  const body = await response.json();
  if (typeof body.access_token !== 'string') throw new SyncFailure('Google did not return an access token.');
  return body.access_token;
}

export type SyncResult = {
  status: 'complete' | 'needs_review' | 'busy' | 'disabled' | 'failed';
  message: string;
};

const sameHeader = (a: string, b: string) => a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();

async function sync(ctx: ActionCtx, scheduled: boolean): Promise<SyncResult> {
  const token = randomUUID();
  const run = await ctx.runMutation(internal.rentSync.begin, { scheduled, token });
  if (run.kind === 'disabled') return { status: 'disabled', message: 'Scheduled sync is switched off.' };
  if (run.kind === 'busy') return { status: 'busy', message: 'A sync is already running. Try again in a few minutes.' };
  try {
    const accessToken = await googleToken();
    const response = await fetch(
      // Raw numbers (so ₦1,500,000 arrives as 1500000) but dates as the text shown in the cell.
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(run.sheetId)}/values/${encodeURIComponent(run.sheetRange)}?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=FORMATTED_STRING`,
      { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(TIMEOUT) },
    );
    if (response.status === 403) throw new SyncFailure('Google denied access. Share the spreadsheet with the service account email as a Viewer.');
    if (response.status === 404) throw new SyncFailure('Google could not find that spreadsheet. Check the Spreadsheet ID in Settings.');
    if (response.status === 400) throw new SyncFailure('Google could not read that range. Check the sheet tab name and range (for example Rent!A1:Z1000).');
    if (!response.ok) throw new SyncFailure(`Google Sheets answered HTTP ${response.status}. Try again shortly.`);
    const text = await response.text();
    if (text.length > 2000000) throw new SyncFailure('The sheet range is too large. Reduce the range in Settings.');
    const values: unknown = JSON.parse(text).values ?? [];
    if (!Array.isArray(values) || !values.length || values.some(row => !Array.isArray(row))) throw new SyncFailure('The sheet range is empty. The first row must hold the column headers.');
    if (values.length > 1001) throw new SyncFailure('The sheet has more than 1,000 data rows. Reduce the range in Settings.');
    const rows = values as unknown[][];
    const headers = rows[0].map(cell => String(cell ?? '').trim());
    const mapping = run.columnMapping;
    const columns = Object.entries(mapping).filter(([, header]) => header);
    const absent = columns.map(([, header]) => header).filter(header => headers.filter(h => sameHeader(h, header)).length !== 1);
    if (absent.length) throw new SyncFailure(`These mapped columns are missing from the sheet's header row, or appear twice: ${absent.join(', ')}. Check the spelling in Settings.`);
    const index = Object.fromEntries(columns.map(([field, header]) => [field, headers.findIndex(h => sameHeader(h, header))]));
    const parsed = rows.slice(1).map((row, position) => ({
      rowNumber: position + 2,
      row: Object.fromEntries(Object.keys(mapping).map(field => [field, field in index ? String(row[index[field]] ?? '').trim() : ''])) as Record<keyof typeof mapping, string>,
    })).filter(entry => Object.values(entry.row).some(Boolean));

    // A tenant or landlord ID that is reused for different people would merge them: refuse those rows.
    const tenantRows = new Map<string, number>();
    const landlordNames = new Map<string, Set<string>>();
    for (const { row } of parsed) {
      tenantRows.set(row.tenantId, (tenantRows.get(row.tenantId) ?? 0) + 1);
      landlordNames.set(row.landlordId, (landlordNames.get(row.landlordId) ?? new Set<string>()).add(normalizeName(row.landlordName)));
    }
    const tally = { created: 0, updated: 0, unchanged: 0, review: 0, paidWithoutPeriod: 0 };
    for (const { rowNumber, row } of parsed) {
      const rowHash = JSON.stringify(row);
      const problem = row.tenantId && (tenantRows.get(row.tenantId) ?? 0) > 1 ? 'This tenant ID appears on more than one row. Each tenant must have exactly one row. Nothing from this row was applied.'
        : row.landlordId && (landlordNames.get(row.landlordId)?.size ?? 0) > 1 ? 'The same landlord ID is used with different landlord names. Nothing from this row was applied.'
        : null;
      const result = problem ? { outcome: 'invalid' as const, message: problem, periodSkipped: false } : await ctx.runMutation(internal.rentSync.importRow, { token, row });
      if (result.outcome === 'invalid' || result.outcome === 'conflict') {
        tally.review++;
        await ctx.runMutation(internal.rentSync.issue, { token, rowNumber, message: result.message ?? 'This row could not be imported.', rowHash });
      } else {
        tally[result.outcome]++;
        if (result.periodSkipped) tally.paidWithoutPeriod++;
      }
    }
    const summary = [
      `${tally.created} added`, `${tally.updated} updated`, `${tally.unchanged} unchanged`,
      ...(tally.paidWithoutPeriod ? [`${tally.paidWithoutPeriod} marked Paid in the sheet (no rental period created: payments are recorded in the app)`] : []),
      ...(tally.review ? [`${tally.review} need review`] : []),
    ].join(', ');
    await ctx.runMutation(internal.rentSync.finish, { token, summary });
    return { status: tally.review ? 'needs_review' : 'complete', message: `${parsed.length} row${parsed.length === 1 ? '' : 's'} read: ${summary}.` };
  } catch (error) {
    const message = error instanceof SyncFailure ? error.message : 'The sync could not finish. Check the Google configuration and try again.';
    await ctx.runMutation(internal.rentSync.finish, { token, error: message });
    return { status: 'failed', message };
  }
}

export const syncNow = action({ args: {}, handler: async (ctx): Promise<SyncResult> => {
  await ctx.runQuery(internal.rent.authorize, {});
  return sync(ctx, false);
} });
export const syncScheduled = internalAction({ args: {}, handler: async (ctx): Promise<SyncResult> => sync(ctx, true) });
