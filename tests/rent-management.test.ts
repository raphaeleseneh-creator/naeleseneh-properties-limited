/// <reference types="vite/client" />
import { registerCore, sessionIdentity } from '@convex-dev/auth/test';
import { registerEmail } from '@convex-dev/auth/components/email/test';
import { registerPassword } from '@convex-dev/auth/components/password/test';
import { registerGoogleOauth } from '@convex-dev/auth/components/google/test';
import { convexTest } from 'convex-test';
import { createVerify, generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { api, internal } from '../convex/_generated/api';
import schema from '../convex/schema';
import { lagosNow, phone, renderTemplate, reminderDates, sheetAmount, sheetPaymentStatus, validateTemplate } from '../convex/rentRules';

// Like the other backend tests: the password library's WASM cannot load under the runner.
vi.mock('password-hash-wasm/argon2id', () => ({
  hashPassword: async (value: string) => `hashed:${value}`,
  verifyPassword: async (value: string, hash: string) => hash === `hashed:${value}`,
}));

Object.assign(process.env, {
  SITE_URL: 'http://localhost:3000',
  CONVEX_SITE_URL: 'https://test.convex.site/oauth/google',
  CONVEX_CLOUD_URL: 'https://test.convex.cloud',
  BOOTSTRAP_ADMIN_EMAIL: 'owner@example.com',
  AUTH_GOOGLE_CLIENT_ID: 'test.apps.googleusercontent.com',
  AUTH_GOOGLE_CLIENT_SECRET: 'test-secret',
  CLIENT_ID: 'test.apps.googleusercontent.com',
  CLIENT_SECRET: 'test-secret',
  // Account emails take the Gmail path, whose scheduled sender is held and never runs here.
  GMAIL_USER: 'sender@example.com',
  GMAIL_APP_PASSWORD: 'aaaa bbbb cccc dddd',
});

const modules = import.meta.glob('../convex/**/*.*s');
const password = 'correct horse battery staple';
let visitor = 0;

// 08:00 on 10 March 2027 in Lagos (UTC+1). Only Date and the timers are faked: scheduled
// functions are held, so tests run the rent jobs themselves and nothing else.
const NOW = '2027-03-10T07:00:00.000Z';
const AFTER_SEND_TIME = '2027-03-10T08:05:00.000Z'; // 09:05 in Lagos
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'setInterval', 'Date'] });
  vi.setSystemTime(new Date(NOW));
  for (const name of ['RENT_RESEND_API_KEY', 'RENT_SENDER_EMAIL', 'RESEND_API_KEY', 'SENDER_EMAIL', 'RENT_WHATSAPP_TOKEN', 'RENT_WHATSAPP_PHONE_ID', 'RENT_WHATSAPP_API_VERSION', 'RENT_GOOGLE_SERVICE_ACCOUNT_EMAIL', 'RENT_GOOGLE_PRIVATE_KEY']) {
    vi.stubEnv(name, '');
  }
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function setup() {
  const t = convexTest(schema, modules);
  registerCore(t); registerEmail(t); registerPassword(t); registerGoogleOauth(t);
  return t.withRequestMetadata({ ip: `10.0.2.${(visitor++ % 250) + 1}` });
}
type T = ReturnType<typeof setup>;

async function emailAccount(t: T, email: string) {
  const started: any = await t.mutation(api.auth.signUpWithEmailPassword, { email, password });
  expect(started.success).toBe(true);
  const jobs: any[] = await t.run((ctx) => ctx.db.system.query('_scheduled_functions').collect());
  const mail = jobs.map((job) => job.args[0]).filter((args) => args?.to?.includes?.(email)).pop();
  const link = mail.text.match(/http:\/\/localhost:3000\/verify-email\S+/)[0];
  const done: any = await t.mutation(api.auth.completeSignUpWithEmailPassword, {
    emailCode: new URL(link).searchParams.get('code')!, browserSecret: started.browserSecret,
  });
  expect(done.status).toBe('complete');
  return t.withIdentity(sessionIdentity(done.tokens));
}
type Client = Awaited<ReturnType<typeof emailAccount>>;

/** The developer account is staff from the moment it signs in. */
async function staff(t: T) {
  const owner = await emailAccount(t, 'owner@example.com');
  expect(await owner.query(api.roles.me)).toMatchObject({ role: 'staff', approvalStatus: 'approved' });
  return owner;
}
async function realtor(t: T, owner: Client, email: string) {
  await owner.mutation(api.roles.invite, { email, role: 'realtor' });
  const person = await emailAccount(t, email);
  expect(await person.query(api.roles.me)).toMatchObject({ role: 'realtor', approvalStatus: 'approved' });
  return person;
}

const settingsArgs = {
  officeEmail: 'office@example.com', sendTime: '09:00', remindersEnabled: true,
  emailSubject: 'Rent reminder: {{property}}',
  emailBody: 'Hello {{tenantName}}, rent of {{rentAmount}} for {{property}} is due on {{dueDate}}.',
  officeSubject: 'Rent reminder: {{tenantName}}',
  officeBody: 'Reminder for {{tenantName}}: {{rentAmount}} for {{property}} is due on {{dueDate}}.',
  whatsappTemplate: 'rent_reminder', whatsappLanguage: 'en',
  sheetId: '', sheetRange: 'Rent!A1:Z1000', syncEnabled: false,
  columnMapping: {
    landlordId: 'Landlord ID', landlordName: 'Landlord', tenantId: 'Tenant ID', tenantName: 'Tenant', email: 'Email',
    whatsapp: 'WhatsApp', property: 'Property', amount: 'Rent amount', dueDate: 'Due date',
    startDate: 'Tenancy start', endDate: 'Tenancy end', paymentStatus: 'Payment status',
  },
};
const SHEET_ID = 'abcdefghijklmnopqrstuvwxyz0123456789';

async function seed(owner: Client, due = '2027-03-17', amount = 1500000) {
  const landlordId = await owner.mutation(api.rent.saveLandlord, { name: 'Chief Obi', email: 'obi@example.com', phone: '08031112222', notes: '' });
  const tenantId = await owner.mutation(api.rent.saveTenant, {
    name: 'Ada Okafor', email: 'Ada@Example.com', whatsapp: '08033443794', property: '12 Admiralty Way, Lekki', landlordId,
    startDate: '2026-04-01', endDate: '2027-03-31', notes: '', firstDueDate: due, firstAmount: amount,
  });
  const { periods } = await owner.query(api.rent.workspace, {});
  return { landlordId, tenantId, periodId: periods[0]._id };
}
const reminderRows = (t: T) => t.run((ctx) => ctx.db.query('rentReminders').collect());
const deliverAll = async (t: T) => {
  for (const reminder of await reminderRows(t)) if (reminder.status === 'queued') await t.action(internal.rentIntegrations.deliver, { id: reminder._id });
};
const configureEmail = () => { vi.stubEnv('RENT_RESEND_API_KEY', 're_test_key'); vi.stubEnv('RENT_SENDER_EMAIL', 'rent@company.example'); };
const configureWhatsapp = () => {
  vi.stubEnv('RENT_WHATSAPP_TOKEN', 'wa-secret-token'); vi.stubEnv('RENT_WHATSAPP_PHONE_ID', '123456789012'); vi.stubEnv('RENT_WHATSAPP_API_VERSION', 'v23.0');
};
const sentTo = (calls: { url: string; init?: RequestInit }[]) => calls.map((call) => ({ url: call.url, body: JSON.parse(String(call.init?.body ?? '{}')), headers: call.init?.headers as Record<string, string> }));
function mockProviders(answers: { resend?: () => Response; graph?: () => Response } = {}) {
  const calls: { url: string; init?: RequestInit }[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    if (String(url).startsWith('https://api.resend.com/')) return (answers.resend ?? (() => Response.json({ id: `em_${calls.length}` })))();
    if (String(url).startsWith('https://graph.facebook.com/')) return (answers.graph ?? (() => Response.json({ messages: [{ id: `wamid.${calls.length}` }] })))();
    throw new Error(`Unexpected request to ${url}`);
  }));
  return calls;
}

describe('dates, validation and templates', () => {
  test('the first reminder is the same day of the previous month, or that month’s last day', () => {
    expect(reminderDates('2027-03-31').month).toBe('2027-02-28');
    expect(reminderDates('2028-03-31').month).toBe('2028-02-29'); // leap year
    expect(reminderDates('2027-03-30').month).toBe('2027-02-28');
    expect(reminderDates('2027-05-31').month).toBe('2027-04-30');
    expect(reminderDates('2027-01-31').month).toBe('2026-12-31');
    expect(reminderDates('2027-03-15').month).toBe('2027-02-15');
    expect(reminderDates('2027-01-05').month).toBe('2026-12-05');
    expect(reminderDates('2027-12-31').month).toBe('2027-11-30');
  });

  test('14 and 7 days before cross month and year ends correctly', () => {
    expect(reminderDates('2027-03-10')).toEqual({ month: '2027-02-10', '14days': '2027-02-24', '7days': '2027-03-03' });
    expect(reminderDates('2027-01-05')).toEqual({ month: '2026-12-05', '14days': '2026-12-22', '7days': '2026-12-29' });
    expect(reminderDates('2028-03-07')['7days']).toBe('2028-02-29');
  });

  test('Lagos time is one hour ahead of UTC, all year', () => {
    expect(lagosNow(Date.parse('2027-03-10T23:30:00Z'))).toEqual({ today: '2027-03-11', time: '00:30' });
    expect(lagosNow(Date.parse('2027-07-01T08:00:00Z'))).toEqual({ today: '2027-07-01', time: '09:00' });
  });

  test('phone numbers must be international; two Nigerian spellings are converted', () => {
    expect(phone('+234 803 344 3794')).toBe('+2348033443794');
    expect(phone('08033443794')).toBe('+2348033443794');
    expect(phone('2348033443794')).toBe('+2348033443794');
    expect(phone('', true)).toBe('');
    for (const bad of ['', 'abc', '12345', '+0123456789', '0803344379']) expect(() => phone(bad)).toThrow(/international/);
  });

  test('sheet amounts and payment statuses are read strictly but kindly', () => {
    expect(sheetAmount('₦1,500,000.00')).toBe(1500000);
    expect(sheetAmount('NGN 250000')).toBe(250000);
    for (const bad of ['', '0', '-5', '12.345', 'free', '1.2.3']) expect(() => sheetAmount(bad)).toThrow();
    expect(sheetPaymentStatus(' PAID ')).toBe('paid');
    expect(sheetPaymentStatus('Pending')).toBe('unpaid');
    expect(() => sheetPaymentStatus('part paid')).toThrow(/not recognised/);
  });

  test('templates accept only the four supported fields', () => {
    expect(renderTemplate('Hi {{tenantName}}: {{rentAmount}} for {{property}} on {{dueDate}}', { tenantName: 'Ada', rentAmount: 'NGN 1', property: 'Flat 2', dueDate: '2027-03-17' }))
      .toBe('Hi Ada: NGN 1 for Flat 2 on 2027-03-17');
    expect(() => validateTemplate('Hi {{tenantName}}')).not.toThrow();
    expect(() => validateTemplate('Hi {{secret}}')).toThrow(/Supported template fields/);
    expect(() => validateTemplate('  ')).toThrow(/required/);
  });
});

describe('access: staff only, nothing public', () => {
  test('visitors, ordinary accounts and realtors cannot read or change anything', async () => {
    const t = setup();
    const owner = await staff(t);
    const { landlordId, tenantId, periodId } = await seed(owner);
    await owner.mutation(api.rent.saveSettings, settingsArgs);
    const reminderId = await t.run((ctx) => ctx.db.insert('rentReminders', { periodId, stage: '7days', channel: 'email', scheduledDate: '2027-03-10', status: 'failed', attempt: 1, updatedAt: Date.now() }));
    const issueId = await t.run((ctx) => ctx.db.insert('rentSyncIssues', { rowNumber: 2, message: 'x', status: 'open', createdAt: 1, sheetId: 's', key: 'k' }));
    const buyer = await emailAccount(t, 'buyer@yahoo.com');
    const agent = await realtor(t, owner, 'agent@gmail.com');
    const before = await owner.query(api.rent.workspace, {});

    const attempts = (c: Client | T) => [
      () => c.query(api.rent.workspace, {}),
      () => c.query(api.rent.reminderAttempts, { id: reminderId }),
      () => c.mutation(api.rent.saveLandlord, { name: 'Intruder', email: '', phone: '', notes: '' }),
      () => c.mutation(api.rent.archiveLandlord, { id: landlordId, archived: true }),
      () => c.mutation(api.rent.saveTenant, { name: 'Intruder', email: 'i@example.com', whatsapp: '+2348011111111', property: 'x', landlordId, startDate: '', endDate: '', notes: '' }),
      () => c.mutation(api.rent.archiveTenant, { id: tenantId, archived: true }),
      () => c.mutation(api.rent.savePeriod, { tenantId, dueDate: '2027-09-01', amount: 5 }),
      () => c.mutation(api.rent.markPaid, { periodId, amount: 1500000, paymentDate: '2027-03-10' }),
      () => c.mutation(api.rent.saveSettings, { ...settingsArgs, officeEmail: 'attacker@example.com' }),
      () => c.mutation(api.rent.resolveSyncIssue, { id: issueId }),
      () => c.mutation(api.rent.retryReminder, { id: reminderId }),
      () => c.action(api.rentIntegrations.syncNow, {}),
    ];
    for (const [who, client] of [['visitor', t], ['buyer', buyer], ['realtor', agent]] as const) {
      for (const attempt of attempts(client)) await expect(attempt(), who).rejects.toThrow(/Not authenticated|Not authorized/);
    }
    const after = await owner.query(api.rent.workspace, {});
    expect(after).toEqual(before); // nothing was created, changed, paid or switched
    expect((await owner.query(api.rent.workspace, {})).settings?.officeEmail).toBe('office@example.com');
  });

  test('only the staff-gated functions are public; jobs and provider calls are internal', () => {
    const source = (file: string) => readFileSync(new URL(`../convex/${file}.ts`, import.meta.url), 'utf8');
    const publicExports = (file: string) => [...source(file).matchAll(/export const (\w+) = (?:query|mutation|action)\(/g)].map((m) => m[1]).sort();
    expect(publicExports('rent')).toEqual(['archiveLandlord', 'archiveTenant', 'markPaid', 'reminderAttempts', 'resolveSyncIssue', 'retryReminder', 'saveLandlord', 'savePeriod', 'saveSettings', 'saveTenant', 'workspace']);
    expect(publicExports('rentIntegrations')).toEqual(['syncNow']);
    for (const file of ['rentJobs', 'rentSync', 'rentProviders', 'rentRules', 'rentModel', 'crons']) expect(publicExports(file), file).toEqual([]);
    // every public function starts by checking the caller is approved staff
    const rent = source('rent');
    for (const name of publicExports('rent')) {
      const body = rent.slice(rent.indexOf(`export const ${name} =`)).split(/\nexport const /)[0];
      expect(body, name).toMatch(/await requireStaff\(ctx\)|const staff = await requireStaff\(ctx\)/);
    }
    expect(source('rentIntegrations')).toContain("await ctx.runQuery(internal.rent.authorize, {})");
  });
});

describe('landlords, tenants and rental periods', () => {
  test('records get stable unique IDs and validated contact details', async () => {
    const t = setup();
    const owner = await staff(t);
    const a = await seed(owner);
    const second = await owner.mutation(api.rent.saveLandlord, { name: 'Mrs Bello', email: '', phone: '', notes: '' });
    expect(new Set([a.landlordId, a.tenantId, a.periodId, second]).size).toBe(4);
    const { tenants, landlords, periods } = await owner.query(api.rent.workspace, {});
    expect(tenants[0]).toMatchObject({ name: 'Ada Okafor', email: 'ada@example.com', whatsapp: '+2348033443794', landlordId: a.landlordId });
    expect(landlords.find((l) => l._id === a.landlordId)?.phone).toBe('+2348031112222');
    expect(periods[0]).toMatchObject({ dueDate: '2027-03-17', amount: 1500000, status: 'unpaid' });
    const bad = { landlordId: a.landlordId, startDate: '', endDate: '', notes: '' };
    await expect(owner.mutation(api.rent.saveLandlord, { name: ' ', email: '', phone: '', notes: '' })).rejects.toThrow(/Landlord name is required/);
    await expect(owner.mutation(api.rent.saveLandlord, { name: 'X', email: 'not-an-email', phone: '', notes: '' })).rejects.toThrow(/valid email/);
    await expect(owner.mutation(api.rent.saveTenant, { ...bad, name: 'B', email: 'b@example.com', whatsapp: '123', property: 'P' })).rejects.toThrow(/international phone/);
    await expect(owner.mutation(api.rent.saveTenant, { ...bad, name: 'B', email: 'nope', whatsapp: '+2348011111111', property: 'P' })).rejects.toThrow(/valid email/);
    await expect(owner.mutation(api.rent.saveTenant, { ...bad, name: 'B', email: 'b@example.com', whatsapp: '+2348011111111', property: ' ' })).rejects.toThrow(/Property/);
    await expect(owner.mutation(api.rent.saveTenant, { ...bad, name: 'B', email: 'b@example.com', whatsapp: '+2348011111111', property: 'P', startDate: '2027-02-30' })).rejects.toThrow(/valid date/);
    await expect(owner.mutation(api.rent.saveTenant, { ...bad, name: 'B', email: 'b@example.com', whatsapp: '+2348011111111', property: 'P', startDate: '2027-05-01', endDate: '2027-04-01' })).rejects.toThrow(/on or after/);
  });

  test('a tenant is created with its first rent in one step, or not at all', async () => {
    const t = setup();
    const owner = await staff(t);
    const { landlordId } = await seed(owner);
    const base = { name: 'Bayo', email: 'bayo@example.com', whatsapp: '+2348022222222', property: '4 Palm Close', landlordId, startDate: '', endDate: '', notes: '' };
    await expect(owner.mutation(api.rent.saveTenant, { ...base, firstDueDate: '2027-06-01', firstAmount: -5 })).rejects.toThrow(/positive/);
    await expect(owner.mutation(api.rent.saveTenant, { ...base, firstDueDate: '2027-06-01' })).rejects.toThrow(/both/);
    expect((await owner.query(api.rent.workspace, {})).tenants).toHaveLength(1);
    const id = await owner.mutation(api.rent.saveTenant, { ...base, firstDueDate: '2027-06-01', firstAmount: 800000 });
    const data = await owner.query(api.rent.workspace, {});
    expect(data.periods.filter((p) => p.tenantId === id)).toHaveLength(1);
    await expect(owner.mutation(api.rent.saveTenant, { ...base, id, firstDueDate: '2027-07-01', firstAmount: 1 })).rejects.toThrow(/only be set when a tenant is created/);
  });

  test('the same person at the same property cannot be added twice', async () => {
    const t = setup();
    const owner = await staff(t);
    const { landlordId } = await seed(owner);
    await expect(owner.mutation(api.rent.saveTenant, {
      name: 'Ada again', email: 'ada@example.com', whatsapp: '+2348033443794', property: '12 ADMIRALTY WAY, LEKKI', landlordId,
      startDate: '', endDate: '', notes: '', firstDueDate: '2027-08-01', firstAmount: 1,
    })).rejects.toThrow(/already exists/);
  });

  test('tenants are grouped under an active landlord, and a landlord with active tenants cannot be archived', async () => {
    const t = setup();
    const owner = await staff(t);
    const { landlordId, tenantId } = await seed(owner);
    await expect(owner.mutation(api.rent.archiveLandlord, { id: landlordId, archived: true })).rejects.toThrow(/active tenants/);
    await owner.mutation(api.rent.archiveTenant, { id: tenantId, archived: true });
    await owner.mutation(api.rent.archiveLandlord, { id: landlordId, archived: true });
    const data = await owner.query(api.rent.workspace, {});
    expect(data.landlords[0].archived).toBe(true);
    expect(data.periods).toHaveLength(1); // archiving keeps history
    await expect(owner.mutation(api.rent.archiveTenant, { id: tenantId, archived: false })).rejects.toThrow(/Restore the landlord/);
    await expect(owner.mutation(api.rent.saveTenant, { name: 'C', email: 'c@example.com', whatsapp: '+2348033333333', property: 'P', landlordId, startDate: '', endDate: '', notes: '' })).rejects.toThrow(/active landlord/);
    await owner.mutation(api.rent.archiveLandlord, { id: landlordId, archived: false });
    await owner.mutation(api.rent.archiveTenant, { id: tenantId, archived: false });
    expect((await owner.query(api.rent.workspace, {})).tenants[0].archived).toBe(false);
  });

  test('rental periods cannot repeat a due date, and paid periods cannot be edited', async () => {
    const t = setup();
    const owner = await staff(t);
    const { tenantId, periodId } = await seed(owner);
    await expect(owner.mutation(api.rent.savePeriod, { tenantId, dueDate: '2027-03-17', amount: 1 })).rejects.toThrow(/already has a rental period/);
    await owner.mutation(api.rent.savePeriod, { id: periodId, tenantId, dueDate: '2027-03-20', amount: 1600000 });
    await owner.mutation(api.rent.markPaid, { periodId, amount: 1600000, paymentDate: '2027-03-10' });
    await expect(owner.mutation(api.rent.savePeriod, { id: periodId, tenantId, dueDate: '2027-03-21', amount: 1 })).rejects.toThrow(/immutable/);
  });

  test('the schedule of a period cannot be moved once reminders exist for it', async () => {
    const t = setup();
    const owner = await staff(t);
    const { tenantId, periodId } = await seed(owner);
    await owner.mutation(api.rent.saveSettings, settingsArgs);
    vi.setSystemTime(new Date(AFTER_SEND_TIME));
    await t.mutation(internal.rentJobs.scan, {});
    await expect(owner.mutation(api.rent.savePeriod, { id: periodId, tenantId, dueDate: '2027-04-17', amount: 1500000 })).rejects.toThrow(/Reminders already exist/);
    await owner.mutation(api.rent.savePeriod, { id: periodId, tenantId, dueDate: '2027-03-17', amount: 1700000 }); // same date: amount may change
  });
});

describe('marking rent paid', () => {
  test('records the amount and date, settles only that period and refuses repeats', async () => {
    const t = setup();
    const owner = await staff(t);
    const { tenantId, periodId } = await seed(owner);
    const next = await owner.mutation(api.rent.savePeriod, { tenantId, dueDate: '2028-03-17', amount: 1650000 });
    await expect(owner.mutation(api.rent.markPaid, { periodId, amount: 1500000, paymentDate: '2027-03-11' })).rejects.toThrow(/future/);
    await expect(owner.mutation(api.rent.markPaid, { periodId, amount: 0, paymentDate: '2027-03-10' })).rejects.toThrow(/positive/);
    await expect(owner.mutation(api.rent.markPaid, { periodId, amount: 1500000, paymentDate: 'yesterday' })).rejects.toThrow(/valid date/);
    await owner.mutation(api.rent.markPaid, { periodId, amount: 1400000, paymentDate: '2027-03-09' }); // may differ from the expected rent
    const data = await owner.query(api.rent.workspace, {});
    expect(data.payments).toHaveLength(1);
    expect(data.payments[0]).toMatchObject({ periodId, tenantId, amount: 1400000, paymentDate: '2027-03-09' });
    expect(data.periods.find((p) => p._id === periodId)?.status).toBe('paid');
    expect(data.periods.find((p) => p._id === next)).toMatchObject({ status: 'unpaid', amount: 1650000 });
    await expect(owner.mutation(api.rent.markPaid, { periodId, amount: 1, paymentDate: '2027-03-09' })).rejects.toThrow(/already paid/);
    expect((await owner.query(api.rent.workspace, {})).payments).toHaveLength(1);
  });

  test('stops the reminders still waiting, but keeps the record of those already attempted', async () => {
    const t = setup();
    const owner = await staff(t);
    const { periodId } = await seed(owner);
    await owner.mutation(api.rent.saveSettings, settingsArgs);
    vi.setSystemTime(new Date(AFTER_SEND_TIME));
    await t.mutation(internal.rentJobs.scan, {});
    const [first] = await reminderRows(t);
    await t.run((ctx) => ctx.db.patch(first._id, { status: 'accepted', providerId: 'em_1' }));
    await owner.mutation(api.rent.markPaid, { periodId, amount: 1500000, paymentDate: '2027-03-10' });
    const rows = await reminderRows(t);
    expect(rows.find((r) => r._id === first._id)?.status).toBe('accepted');
    expect(rows.filter((r) => r._id !== first._id).map((r) => r.status)).toEqual(['cancelled', 'cancelled']);
    // and nothing is queued for a paid period later on
    vi.setSystemTime(new Date('2027-03-17T08:05:00.000Z'));
    await t.mutation(internal.rentJobs.scan, {});
    expect(await reminderRows(t)).toHaveLength(3);
  });
});

describe('scheduled reminders', () => {
  test('nothing is queued until reminders are enabled and the Lagos send time has come', async () => {
    const t = setup();
    const owner = await staff(t);
    await seed(owner); // 08:00 in Lagos, rent due in 7 days
    await t.mutation(internal.rentJobs.scan, {}); // no settings yet
    expect(await reminderRows(t)).toHaveLength(0);
    await owner.mutation(api.rent.saveSettings, { ...settingsArgs, remindersEnabled: false });
    vi.setSystemTime(new Date(AFTER_SEND_TIME));
    await t.mutation(internal.rentJobs.scan, {}); // switched off, even though the time has come
    expect(await reminderRows(t)).toHaveLength(0);
  });

  test('reminders wait for the send time (the clock only moves forward in these tests)', async () => {
    const t = setup();
    const owner = await staff(t);
    await seed(owner);
    await owner.mutation(api.rent.saveSettings, settingsArgs);
    await t.mutation(internal.rentJobs.scan, {}); // 08:00 in Lagos
    expect(await reminderRows(t)).toHaveLength(0);
    vi.setSystemTime(new Date('2027-03-10T07:59:00.000Z')); // 08:59
    await t.mutation(internal.rentJobs.scan, {});
    expect(await reminderRows(t)).toHaveLength(0);
    vi.setSystemTime(new Date('2027-03-10T08:00:00.000Z')); // 09:00
    await t.mutation(internal.rentJobs.scan, {});
    expect(await reminderRows(t)).toHaveLength(3);
  });

  test('a configurable send time is honoured', async () => {
    const t = setup();
    const owner = await staff(t);
    await seed(owner);
    await owner.mutation(api.rent.saveSettings, { ...settingsArgs, sendTime: '14:30' });
    vi.setSystemTime(new Date(AFTER_SEND_TIME));
    await t.mutation(internal.rentJobs.scan, {});
    expect(await reminderRows(t)).toHaveLength(0);
    vi.setSystemTime(new Date('2027-03-10T13:30:00.000Z'));
    await t.mutation(internal.rentJobs.scan, {});
    expect(await reminderRows(t)).toHaveLength(3);
  });

  test('each reminder goes to the tenant by email and WhatsApp and to the office, once, however often the job runs', async () => {
    const t = setup();
    const owner = await staff(t);
    await seed(owner); // due in 7 days
    await owner.mutation(api.rent.saveSettings, settingsArgs);
    vi.setSystemTime(new Date(AFTER_SEND_TIME));
    await Promise.all([t.mutation(internal.rentJobs.scan, {}), t.mutation(internal.rentJobs.scan, {})]);
    await t.mutation(internal.rentJobs.scan, {});
    const rows = await reminderRows(t);
    expect(rows.map((r) => `${r.stage}/${r.channel}/${r.scheduledDate}`).sort()).toEqual([
      '7days/email/2027-03-10', '7days/office/2027-03-10', '7days/whatsapp/2027-03-10',
    ]);
    const jobs: any[] = await t.run((ctx) => ctx.db.system.query('_scheduled_functions').collect());
    expect(jobs.filter((job) => job.name.includes('rentIntegrations:deliver'))).toHaveLength(3);
  });

  test('all three stages fire on their own days, including the month-end rule', async () => {
    vi.setSystemTime(new Date('2027-02-20T07:00:00.000Z')); // before anything is saved, so the clock can start earlier
    const t = setup();
    const owner = await staff(t);
    await seed(owner, '2027-03-31');
    await owner.mutation(api.rent.saveSettings, settingsArgs);
    const stagesOn = async (iso: string) => {
      vi.setSystemTime(new Date(iso));
      const before = (await reminderRows(t)).length;
      await t.mutation(internal.rentJobs.scan, {});
      return (await reminderRows(t)).slice(before).map((r) => r.stage);
    };
    expect(await stagesOn('2027-02-27T08:05:00.000Z')).toEqual([]);
    expect(new Set(await stagesOn('2027-02-28T08:05:00.000Z'))).toEqual(new Set(['month'])); // 31 March -> 28 February
    expect(new Set(await stagesOn('2027-03-17T08:05:00.000Z'))).toEqual(new Set(['14days']));
    expect(new Set(await stagesOn('2027-03-24T08:05:00.000Z'))).toEqual(new Set(['7days']));
    expect(await stagesOn('2027-03-25T08:05:00.000Z')).toEqual([]);
    expect(await reminderRows(t)).toHaveLength(9);
  });

  test('a leap-year month-end uses 29 February', async () => {
    const t = setup();
    const owner = await staff(t);
    await seed(owner, '2028-03-31');
    await owner.mutation(api.rent.saveSettings, settingsArgs);
    vi.setSystemTime(new Date('2028-02-29T08:05:00.000Z'));
    await t.mutation(internal.rentJobs.scan, {});
    expect((await reminderRows(t)).map((r) => r.stage)).toEqual(['month', 'month', 'month']);
  });

  test('archived tenants and landlords get no reminders', async () => {
    const t = setup();
    const owner = await staff(t);
    const { tenantId } = await seed(owner);
    await owner.mutation(api.rent.saveSettings, settingsArgs);
    await owner.mutation(api.rent.archiveTenant, { id: tenantId, archived: true });
    vi.setSystemTime(new Date(AFTER_SEND_TIME));
    await t.mutation(internal.rentJobs.scan, {});
    expect(await reminderRows(t)).toHaveLength(0);
  });
});

describe('delivery', () => {
  async function queued(t: T, owner: Client) {
    await seed(owner);
    await owner.mutation(api.rent.saveSettings, settingsArgs);
    vi.setSystemTime(new Date(AFTER_SEND_TIME));
    await t.mutation(internal.rentJobs.scan, {});
  }

  test('without provider credentials nothing is sent and the log says so', async () => {
    const t = setup();
    const owner = await staff(t);
    const calls = mockProviders();
    await queued(t, owner);
    await deliverAll(t);
    expect(calls).toHaveLength(0);
    const rows = await reminderRows(t);
    expect(rows.map((r) => r.status)).toEqual(['not_configured', 'not_configured', 'not_configured']);
    expect(rows.every((r) => /not configured|not set/i.test(r.error ?? '') && /Nothing was sent/.test(r.error ?? ''))).toBe(true);
    const data = await owner.query(api.rent.workspace, {});
    expect(data.integrations.email).toMatchObject({ configured: false, missing: ['RENT_RESEND_API_KEY', 'RENT_SENDER_EMAIL'] });
    expect(data.integrations.whatsapp.configured).toBe(false);
    expect(data.integrations.sheets.configured).toBe(false);
  });

  test('with credentials each channel is sent with the rendered template and recorded as accepted', async () => {
    const t = setup();
    const owner = await staff(t);
    configureEmail(); configureWhatsapp();
    const calls = mockProviders();
    await queued(t, owner);
    await deliverAll(t);
    const sent = sentTo(calls);
    expect(sent).toHaveLength(3);
    const emails = sent.filter((s) => s.url.startsWith('https://api.resend.com'));
    const tenantMail = emails.find((s) => s.body.to[0] === 'ada@example.com')!;
    const officeMail = emails.find((s) => s.body.to[0] === 'office@example.com')!;
    expect(tenantMail.body).toMatchObject({ from: 'Naeleseneh Properties <rent@company.example>', subject: 'Rent reminder: 12 Admiralty Way, Lekki' });
    expect(tenantMail.body.text).toBe('Hello Ada Okafor, rent of NGN 1,500,000.00 for 12 Admiralty Way, Lekki is due on 2027-03-17.');
    expect(officeMail.body.subject).toBe('Rent reminder: Ada Okafor');
    expect(tenantMail.headers.Authorization).toBe('Bearer re_test_key');
    expect(tenantMail.headers['Idempotency-Key']).toMatch(/^rent-.+-1$/);
    const wa = sent.find((s) => s.url.startsWith('https://graph.facebook.com'))!;
    expect(wa.url).toBe('https://graph.facebook.com/v23.0/123456789012/messages');
    expect(wa.body).toMatchObject({ messaging_product: 'whatsapp', to: '2348033443794', type: 'template', template: { name: 'rent_reminder', language: { code: 'en' } } });
    expect(wa.body.template.components[0].parameters.map((p: any) => p.text)).toEqual(['Ada Okafor', '12 Admiralty Way, Lekki', 'NGN 1,500,000.00', '2027-03-17']);
    const rows = await reminderRows(t);
    expect(rows.map((r) => r.status)).toEqual(['accepted', 'accepted', 'accepted']);
    expect(rows.every((r) => r.providerId && r.attempt === 1 && r.attemptedAt)).toBe(true);
    const attempts = await t.run((ctx) => ctx.db.query('rentReminderAttempts').collect());
    expect(attempts).toHaveLength(3);
  });

  test('email can fall back on the sign-in email sender, but not on a test address', async () => {
    const t = setup();
    const owner = await staff(t);
    vi.stubEnv('RESEND_API_KEY', 're_signin_key'); vi.stubEnv('SENDER_EMAIL', 'onboarding@resend.dev');
    expect((await owner.query(api.rent.workspace, {})).integrations.email.configured).toBe(false);
    vi.stubEnv('SENDER_EMAIL', 'no-reply@company.example');
    expect((await owner.query(api.rent.workspace, {})).integrations.email.configured).toBe(true);
  });

  test('credentials never reach the database or the browser', async () => {
    const t = setup();
    const owner = await staff(t);
    configureEmail(); configureWhatsapp();
    mockProviders();
    await queued(t, owner);
    await deliverAll(t);
    const everything = JSON.stringify([
      await owner.query(api.rent.workspace, {}),
      await t.run(async (ctx) => [await ctx.db.query('rentReminders').collect(), await ctx.db.query('rentReminderAttempts').collect(), await ctx.db.query('rentSettings').collect()]),
    ]);
    for (const secret of ['wa-secret-token', 're_test_key']) expect(everything).not.toContain(secret);
    expect((await owner.query(api.rent.workspace, {})).settings).not.toHaveProperty('syncToken');
  });

  test('a repeated or concurrent run cannot send the same reminder twice', async () => {
    const t = setup();
    const owner = await staff(t);
    configureEmail(); configureWhatsapp();
    const calls = mockProviders();
    await queued(t, owner);
    const [first] = await reminderRows(t);
    await Promise.all([t.action(internal.rentIntegrations.deliver, { id: first._id }), t.action(internal.rentIntegrations.deliver, { id: first._id })]);
    await t.action(internal.rentIntegrations.deliver, { id: first._id });
    expect(calls).toHaveLength(1);
    await deliverAll(t);
    await t.mutation(internal.rentJobs.scan, {});
    await deliverAll(t);
    expect(calls).toHaveLength(3);
  });

  test('a reminder that was queued is not sent if the rent is paid before it goes out', async () => {
    const t = setup();
    const owner = await staff(t);
    configureEmail(); configureWhatsapp();
    const calls = mockProviders();
    await queued(t, owner);
    const { periods } = await owner.query(api.rent.workspace, {});
    await owner.mutation(api.rent.markPaid, { periodId: periods[0]._id, amount: 1500000, paymentDate: '2027-03-10' });
    await deliverAll(t);
    for (const reminder of await reminderRows(t)) await t.action(internal.rentIntegrations.deliver, { id: reminder._id });
    expect(calls).toHaveLength(0);
  });

  test('a rejected send is a failure that can be retried today; an unclear one is held for a person to check', async () => {
    const t = setup();
    const owner = await staff(t);
    configureEmail(); configureWhatsapp();
    let graph = () => Response.json({ error: { message: 'private details' } }, { status: 400 });
    const calls = mockProviders({ resend: () => new Response('boom', { status: 502 }), graph: () => graph() });
    await queued(t, owner);
    await deliverAll(t);
    const rows = await reminderRows(t);
    const byChannel = Object.fromEntries(rows.map((r) => [r.channel, r]));
    expect(byChannel.whatsapp).toMatchObject({ status: 'failed', error: expect.stringContaining('HTTP 400') });
    expect(byChannel.whatsapp.error).not.toContain('private details');
    expect(byChannel.email.status).toBe('unknown');
    expect(byChannel.office.status).toBe('unknown');
    await expect(owner.mutation(api.rent.retryReminder, { id: byChannel.email._id })).rejects.toThrow(/Only definitely failed/);

    graph = () => Response.json({ messages: [{ id: 'wamid.retry' }] });
    await owner.mutation(api.rent.retryReminder, { id: byChannel.whatsapp._id });
    await t.action(internal.rentIntegrations.deliver, { id: byChannel.whatsapp._id });
    const retried = (await reminderRows(t)).find((r) => r._id === byChannel.whatsapp._id)!;
    expect(retried).toMatchObject({ status: 'accepted', providerId: 'wamid.retry', attempt: 2 });
    const history = await owner.query(api.rent.reminderAttempts, { id: retried._id });
    expect(history.map((h) => [h.attempt, h.status])).toEqual([[2, 'accepted'], [1, 'failed']]);
    expect(calls.filter((c) => c.url.startsWith('https://graph')).length).toBe(2);
    await expect(owner.mutation(api.rent.retryReminder, { id: retried._id })).rejects.toThrow(/Only definitely failed/);
  });

  test('a failed reminder cannot be retried on a later day', async () => {
    const t = setup();
    const owner = await staff(t);
    configureEmail(); configureWhatsapp();
    mockProviders({ graph: () => new Response('', { status: 400 }) });
    await queued(t, owner);
    await deliverAll(t);
    const failed = (await reminderRows(t)).find((r) => r.status === 'failed')!;
    vi.setSystemTime(new Date('2027-03-11T08:05:00.000Z'));
    await expect(owner.mutation(api.rent.retryReminder, { id: failed._id })).rejects.toThrow(/today/);
  });

  test('an interrupted send is marked unknown, never silently resent', async () => {
    const t = setup();
    const owner = await staff(t);
    await queued(t, owner);
    const [reminder] = await reminderRows(t);
    await t.run((ctx) => ctx.db.patch(reminder._id, { status: 'sending', attempt: 1, updatedAt: Date.now() }));
    await t.mutation(internal.rentJobs.recover, {});
    expect((await reminderRows(t)).find((r) => r._id === reminder._id)?.status).toBe('sending'); // too soon to judge
    vi.setSystemTime(new Date('2027-03-10T08:30:00.000Z'));
    await t.mutation(internal.rentJobs.recover, {});
    expect((await reminderRows(t)).find((r) => r._id === reminder._id)?.status).toBe('unknown');
    await t.action(internal.rentIntegrations.deliver, { id: reminder._id });
    expect((await reminderRows(t)).find((r) => r._id === reminder._id)?.status).toBe('unknown');
  });
});

describe('settings', () => {
  test('are validated, saved and read back without internal fields', async () => {
    const t = setup();
    const owner = await staff(t);
    const bad = async (patch: object, message: RegExp) => expect(owner.mutation(api.rent.saveSettings, { ...settingsArgs, ...patch } as any)).rejects.toThrow(message);
    await bad({ sendTime: '9am' }, /HH:MM/);
    await bad({ sendTime: '24:00' }, /HH:MM/);
    await bad({ officeEmail: '' }, /valid email/); // required once reminders are on
    await bad({ emailBody: 'Dear {{landlord}}' }, /Supported template fields/);
    await bad({ emailSubject: 'two\nlines' }, /single line/);
    await bad({ whatsappTemplate: 'Rent Reminder!' }, /template name/);
    await bad({ whatsappLanguage: 'English' }, /language code/);
    await bad({ sheetId: 'https://docs.google.com/spreadsheets/d/abc' }, /spreadsheet ID/);
    await bad({ sheetRange: 'Rent' }, /range/);
    await bad({ sheetRange: 'Rent!A1:Z5000' }, /range/);
    await bad({ syncEnabled: true }, /Sheet ID/);
    await bad({ columnMapping: { ...settingsArgs.columnMapping, email: 'Tenant' } }, /own column/);
    await bad({ columnMapping: { ...settingsArgs.columnMapping, tenantName: '' } }, /Name the sheet column/);
    await owner.mutation(api.rent.saveSettings, { ...settingsArgs, officeEmail: ' Office@Example.com ', remindersEnabled: false });
    await owner.mutation(api.rent.saveSettings, { ...settingsArgs, remindersEnabled: false, officeEmail: '', columnMapping: { ...settingsArgs.columnMapping, startDate: '', endDate: '' } });
    expect((await owner.query(api.rent.workspace, {})).settings).toMatchObject({ sendTime: '09:00', remindersEnabled: false, columnMapping: { startDate: '', endDate: '' } });
  });
});

describe('Google Sheets import', () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
  const header = ['Landlord ID', 'Landlord', 'Tenant ID', 'Tenant', 'Email', 'WhatsApp', 'Property', 'Rent amount', 'Due date', 'Tenancy start', 'Tenancy end', 'Payment status'];
  const base: Record<string, string | number> = {
    'Landlord ID': 'L1', Landlord: 'Chief Obi', 'Tenant ID': 'T1', Tenant: 'Ada Okafor', Email: 'ada@example.com', WhatsApp: '08033443794',
    Property: '12 Admiralty Way', 'Rent amount': 1500000, 'Due date': '2027-04-30', 'Tenancy start': '2026-05-01', 'Tenancy end': '2027-04-30', 'Payment status': 'Unpaid',
  };
  const line = (overrides: Record<string, string | number> = {}) => header.map((h) => ({ ...base, ...overrides })[h]);

  function mockGoogle(rows: () => unknown[][], sheetStatus = 200) {
    const calls: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      if (String(url).startsWith('https://oauth2.googleapis.com/token')) return Response.json({ access_token: 'sheet-access-token' });
      if (String(url).startsWith('https://sheets.googleapis.com/')) return sheetStatus === 200 ? Response.json({ values: rows() }) : new Response('', { status: sheetStatus });
      throw new Error(`Unexpected request to ${url}`);
    }));
    return calls;
  }
  async function connected(t: T, owner: Client, patch: object = {}) {
    vi.stubEnv('RENT_GOOGLE_SERVICE_ACCOUNT_EMAIL', 'rent-sync@project.iam.gserviceaccount.com');
    vi.stubEnv('RENT_GOOGLE_PRIVATE_KEY', privateKey.replace(/\n/g, '\\n')); // as pasted into an environment variable
    await owner.mutation(api.rent.saveSettings, { ...settingsArgs, remindersEnabled: false, sheetId: SHEET_ID, syncEnabled: true, ...patch });
  }
  const tables = (t: T) => t.run(async (ctx) => ({
    landlords: await ctx.db.query('rentLandlords').collect(), tenants: await ctx.db.query('rentTenants').collect(),
    periods: await ctx.db.query('rentPeriods').collect(), payments: await ctx.db.query('rentPayments').collect(),
    issues: await ctx.db.query('rentSyncIssues').collect(),
  }));

  test('says plainly that Google is not configured, and changes nothing', async () => {
    const t = setup();
    const owner = await staff(t);
    await owner.mutation(api.rent.saveSettings, { ...settingsArgs, sheetId: SHEET_ID });
    const result = await owner.action(api.rentIntegrations.syncNow, {});
    expect(result).toMatchObject({ status: 'failed', message: expect.stringContaining('not configured') });
    expect((await owner.query(api.rent.workspace, {})).settings).toMatchObject({ syncError: expect.stringContaining('not configured') });
    expect((await owner.query(api.rent.workspace, {})).settings?.lastSyncedAt).toBeUndefined();
  });

  test('imports the sheet read-only, authorised with a signed service-account token', async () => {
    const t = setup();
    const owner = await staff(t);
    await connected(t, owner);
    const calls = mockGoogle(() => [header, line(), line({ 'Tenant ID': 'T2', Tenant: 'Bayo', Email: 'bayo@example.com', WhatsApp: '2348022222222', Property: '4 Palm Close', 'Rent amount': '₦800,000', 'Landlord ID': 'L2', Landlord: 'Mrs Bello' })]);
    const result = await owner.action(api.rentIntegrations.syncNow, {});
    expect(result).toMatchObject({ status: 'complete', message: expect.stringContaining('2 added') });
    const data = await tables(t);
    expect(data.landlords.map((l) => l.name).sort()).toEqual(['Chief Obi', 'Mrs Bello']);
    expect(data.tenants.map((x) => [x.name, x.whatsapp]).sort()).toEqual([['Ada Okafor', '+2348033443794'], ['Bayo', '+2348022222222']]);
    expect(data.periods.map((p) => [p.dueDate, p.amount, p.status]).sort((x, y) => Number(x[1]) - Number(y[1]))).toEqual([['2027-04-30', 800000, 'unpaid'], ['2027-04-30', 1500000, 'unpaid']]);
    expect(data.tenants.every((x) => x.externalKey && !x.localModified)).toBe(true);

    // the token request was signed with the service-account key and asks only to read
    const tokenCall = calls.find((c) => c.url.startsWith('https://oauth2.googleapis.com'))!;
    const assertion = new URLSearchParams(String(tokenCall.init?.body)).get('assertion')!;
    const [head, payload, signature] = assertion.split('.');
    expect(createVerify('RSA-SHA256').update(`${head}.${payload}`).verify(publicKey, signature, 'base64url')).toBe(true);
    expect(JSON.parse(Buffer.from(payload, 'base64url').toString())).toMatchObject({ iss: 'rent-sync@project.iam.gserviceaccount.com', scope: 'https://www.googleapis.com/auth/spreadsheets.readonly' });
    const sheetCall = calls.find((c) => c.url.startsWith('https://sheets.googleapis.com'))!;
    expect(sheetCall.url).toContain(`/spreadsheets/${SHEET_ID}/values/Rent!A1%3AZ1000?`);
    expect((sheetCall.init?.headers as Record<string, string>).Authorization).toBe('Bearer sheet-access-token');
    expect(calls.every((c) => (c.init?.method ?? 'GET') !== 'PUT' && c.init?.method !== 'PATCH' && c.init?.method !== 'DELETE')).toBe(true);
    const status = (await owner.query(api.rent.workspace, {})).settings!;
    expect(Math.abs(status.lastSyncedAt! - Date.now())).toBeLessThan(5000); // the sync stamps its own completion time
    expect(status.syncSummary).toContain('2 added');
    expect(JSON.stringify(await owner.query(api.rent.workspace, {}))).not.toContain('PRIVATE KEY');
  });

  test('a second sync updates the same records and never duplicates them', async () => {
    const t = setup();
    const owner = await staff(t);
    await connected(t, owner);
    let rows = [header, line()];
    mockGoogle(() => rows);
    await owner.action(api.rentIntegrations.syncNow, {});
    const first = await tables(t);
    expect(await owner.action(api.rentIntegrations.syncNow, {})).toMatchObject({ status: 'complete', message: expect.stringContaining('1 unchanged') });
    expect(await tables(t)).toEqual(first);
    rows = [header, line({ WhatsApp: '08099998888', Landlord: 'Chief A. Obi', 'Rent amount': 1600000 })];
    expect(await owner.action(api.rentIntegrations.syncNow, {})).toMatchObject({ status: 'complete', message: expect.stringContaining('1 updated') });
    const after = await tables(t);
    expect(after.tenants).toHaveLength(1);
    expect(after.landlords).toHaveLength(1);
    expect(after.periods).toHaveLength(1);
    expect(after.tenants[0]).toMatchObject({ _id: first.tenants[0]._id, whatsapp: '+2348099998888' });
    expect(after.landlords[0].name).toBe('Chief A. Obi');
    expect(after.periods[0].amount).toBe(1600000);
  });

  test('bad rows are reported with a reason and never block the good ones', async () => {
    const t = setup();
    const owner = await staff(t);
    await connected(t, owner);
    mockGoogle(() => [header,
      line(),
      line({ 'Tenant ID': 'T2', Email: 'not-an-email' }),
      line({ 'Tenant ID': 'T3', 'Due date': '31/04/2027' }),
      line({ 'Tenant ID': 'T4', 'Rent amount': 'a lot' }),
      line({ 'Tenant ID': 'T5', 'Payment status': 'part paid' }),
      line({ 'Tenant ID': '' }),
      line({ 'Tenant ID': 'T7', 'Tenancy start': '2027-05-01', 'Tenancy end': '2027-04-01' }),
      line({ 'Tenant ID': 'T8', 'Tenant': 'Dup A' }), line({ 'Tenant ID': 'T8', 'Tenant': 'Dup B' }),
      line({ 'Tenant ID': 'T10', 'Landlord ID': 'L9', Landlord: 'Mrs Bello' }), line({ 'Tenant ID': 'T11', 'Landlord ID': 'L9', Landlord: 'Somebody Else' }),
      line({ 'Tenant ID': 'T12', 'Landlord ID': 'L1', Landlord: '  chief   OBI ' }), // same name apart from case and spacing: fine
      [], // blank spreadsheet rows are ignored
    ]);
    const result = await owner.action(api.rentIntegrations.syncNow, {});
    expect(result.status).toBe('needs_review');
    const { tenants, issues } = await tables(t);
    expect(tenants.map((x) => x.externalKey).sort()).toEqual(['T1', 'T12']);
    const messages = issues.map((i) => `${i.rowNumber}: ${i.message}`);
    expect(messages).toEqual(expect.arrayContaining([
      expect.stringMatching(/^3: .*valid email/), expect.stringMatching(/^4: .*valid date in YYYY-MM-DD/), expect.stringMatching(/^5: .*plain number/),
      expect.stringMatching(/^6: .*not recognised/), expect.stringMatching(/^7: .*Tenant ID is required/), expect.stringMatching(/^8: .*before its start/),
      expect.stringMatching(/^9: .*more than one row/), expect.stringMatching(/^10: .*more than one row/),
      expect.stringMatching(/^11: .*different landlord names/), expect.stringMatching(/^12: .*different landlord names/),
    ]));
    expect(issues).toHaveLength(10);
    // running again does not pile up duplicate review items
    await owner.action(api.rentIntegrations.syncNow, {});
    expect((await tables(t)).issues).toHaveLength(issues.length);
    // acknowledging closes an item, and it stays closed until that row changes
    const open = (await owner.query(api.rent.workspace, {})).syncIssues[0];
    await owner.mutation(api.rent.resolveSyncIssue, { id: open._id });
    await owner.action(api.rentIntegrations.syncNow, {});
    expect((await tables(t)).issues).toHaveLength(issues.length);
    expect((await owner.query(api.rent.workspace, {})).syncIssues.filter((i) => i.status === 'open')).toHaveLength(issues.length - 1);
  });

  test('explains a wrong header, a wrong range or an unshared sheet instead of failing silently', async () => {
    const t = setup();
    const owner = await staff(t);
    await connected(t, owner);
    mockGoogle(() => [header.filter((h) => h !== 'Email'), []]);
    expect(await owner.action(api.rentIntegrations.syncNow, {})).toMatchObject({ status: 'failed', message: expect.stringMatching(/missing from the sheet's header row.*Email/) });
    mockGoogle(() => [], 403);
    expect(await owner.action(api.rentIntegrations.syncNow, {})).toMatchObject({ status: 'failed', message: expect.stringContaining('Share the spreadsheet') });
    mockGoogle(() => [], 404);
    expect(await owner.action(api.rentIntegrations.syncNow, {})).toMatchObject({ status: 'failed', message: expect.stringContaining('Spreadsheet ID') });
    mockGoogle(() => [], 400);
    expect(await owner.action(api.rentIntegrations.syncNow, {})).toMatchObject({ status: 'failed', message: expect.stringContaining('range') });
    mockGoogle(() => [[]]);
    expect(await owner.action(api.rentIntegrations.syncNow, {})).toMatchObject({ status: 'failed' });
    const status = (await owner.query(api.rent.workspace, {})).settings!;
    expect(status.syncError).toBeTruthy();
    expect(status.syncRunningAt).toBeUndefined(); // a failed sync does not leave the lock behind
  });

  test('header matching ignores capital letters and spacing, and the tenancy dates are optional', async () => {
    const t = setup();
    const owner = await staff(t);
    await connected(t, owner, { columnMapping: { ...settingsArgs.columnMapping, startDate: '', endDate: '', tenantName: 'tenant  NAME' } });
    mockGoogle(() => [header.filter((h) => !h.startsWith('Tenancy')).map((h) => (h === 'Tenant' ? 'Tenant Name' : h)), line().filter((_, i) => !header[i].startsWith('Tenancy'))]);
    expect(await owner.action(api.rentIntegrations.syncNow, {})).toMatchObject({ status: 'complete' });
    expect((await tables(t)).tenants[0]).toMatchObject({ name: 'Ada Okafor', startDate: '', endDate: '' });
  });

  describe('conflicts: the app wins, and nothing is half-applied', () => {
    test('a tenant edited in the app is not overwritten; the disagreement is reported', async () => {
      const t = setup();
      const owner = await staff(t);
      await connected(t, owner);
      let rows = [header, line()];
      mockGoogle(() => rows);
      await owner.action(api.rentIntegrations.syncNow, {});
      const { tenants } = await owner.query(api.rent.workspace, {});
      await owner.mutation(api.rent.saveTenant, { id: tenants[0]._id, name: 'Ada Okafor', email: 'ada.new@example.com', whatsapp: '+2348033443794', property: '12 Admiralty Way', landlordId: tenants[0].landlordId, startDate: '2026-05-01', endDate: '2027-04-30', notes: 'prefers WhatsApp' });
      rows = [header, line({ Email: 'old-address@example.com', WhatsApp: '08077776666' })];
      const result = await owner.action(api.rentIntegrations.syncNow, {});
      expect(result.status).toBe('needs_review');
      const after = await tables(t);
      expect(after.tenants[0]).toMatchObject({ email: 'ada.new@example.com', whatsapp: '+2348033443794', notes: 'prefers WhatsApp' });
      expect(after.issues).toHaveLength(1);
      expect(after.issues[0].message).toMatch(/edited in the app.*email, WhatsApp number.*differ.*Nothing from this row was applied/);
      // once the sheet matches the app again the conflict clears and the row syncs
      rows = [header, line({ Email: 'ada.new@example.com' })];
      expect(await owner.action(api.rentIntegrations.syncNow, {})).toMatchObject({ status: 'complete' });
    });

    test('a payment recorded in the app survives the sheet saying unpaid or a different amount', async () => {
      const t = setup();
      const owner = await staff(t);
      await connected(t, owner);
      let rows = [header, line()];
      mockGoogle(() => rows);
      await owner.action(api.rentIntegrations.syncNow, {});
      const { periods } = await owner.query(api.rent.workspace, {});
      await owner.mutation(api.rent.markPaid, { periodId: periods[0]._id, amount: 1500000, paymentDate: '2027-03-09' });
      rows = [header, line({ WhatsApp: '08011112222' })]; // sheet still says Unpaid, but the contact changed
      expect(await owner.action(api.rentIntegrations.syncNow, {})).toMatchObject({ status: 'complete' });
      let data = await tables(t);
      expect(data.tenants[0].whatsapp).toBe('+2348011112222'); // contact details follow the sheet
      expect(data.periods[0].status).toBe('paid'); // the recorded payment is never undone
      expect(data.payments).toHaveLength(1);
      rows = [header, line({ WhatsApp: '08011112222', 'Rent amount': 999 })];
      expect(await owner.action(api.rentIntegrations.syncNow, {})).toMatchObject({ status: 'needs_review' });
      data = await tables(t);
      expect(data.periods[0]).toMatchObject({ status: 'paid', amount: 1500000 });
      expect(data.issues[0].message).toMatch(/set in the app.*app amount was kept/);
    });

    test('the sheet cannot mark rent paid', async () => {
      const t = setup();
      const owner = await staff(t);
      await connected(t, owner);
      let rows = [header, line()];
      mockGoogle(() => rows);
      await owner.action(api.rentIntegrations.syncNow, {});
      rows = [header, line({ 'Payment status': 'Paid' })];
      expect(await owner.action(api.rentIntegrations.syncNow, {})).toMatchObject({ status: 'needs_review' });
      const data = await tables(t);
      expect(data.periods[0].status).toBe('unpaid');
      expect(data.payments).toHaveLength(0);
      expect(data.issues[0].message).toMatch(/cannot mark rent paid/);
    });

    test('rows already marked Paid import the tenant but no rental period and no payment', async () => {
      const t = setup();
      const owner = await staff(t);
      await connected(t, owner);
      mockGoogle(() => [header, line({ 'Payment status': 'Paid' })]);
      const result = await owner.action(api.rentIntegrations.syncNow, {});
      expect(result).toMatchObject({ status: 'complete', message: expect.stringContaining('1 marked Paid in the sheet') });
      const data = await tables(t);
      expect(data.tenants).toHaveLength(1);
      expect(data.periods).toHaveLength(0);
      expect(data.payments).toHaveLength(0);
    });

    test('a new due date becomes the next rental period only when nothing is still owed', async () => {
      const t = setup();
      const owner = await staff(t);
      await connected(t, owner);
      let rows = [header, line()];
      mockGoogle(() => rows);
      await owner.action(api.rentIntegrations.syncNow, {});
      rows = [header, line({ 'Due date': '2028-04-30' })];
      const held = await owner.action(api.rentIntegrations.syncNow, {});
      expect(held.status).toBe('needs_review');
      expect((await tables(t)).issues[0].message).toMatch(/2027-04-30 is still unpaid/);
      expect((await tables(t)).periods).toHaveLength(1);
      const { periods } = await owner.query(api.rent.workspace, {});
      await owner.mutation(api.rent.markPaid, { periodId: periods[0]._id, amount: 1500000, paymentDate: '2027-03-09' });
      expect(await owner.action(api.rentIntegrations.syncNow, {})).toMatchObject({ status: 'complete' });
      const data = await tables(t);
      expect(data.periods.map((p) => [p.dueDate, p.status]).sort()).toEqual([['2027-04-30', 'paid'], ['2028-04-30', 'unpaid']]);
      expect(data.payments).toHaveLength(1);
    });

    test('archived records and manually added duplicates are not resurrected or duplicated', async () => {
      const t = setup();
      const owner = await staff(t);
      await connected(t, owner);
      const landlordId = await owner.mutation(api.rent.saveLandlord, { name: 'Chief Obi', email: '', phone: '', notes: '' });
      await owner.mutation(api.rent.saveTenant, { name: 'Ada Okafor', email: 'ada@example.com', whatsapp: '+2348033443794', property: '12 Admiralty Way', landlordId, startDate: '', endDate: '', notes: '', firstDueDate: '2027-04-30', firstAmount: 1500000 });
      let rows = [header, line()];
      mockGoogle(() => rows);
      expect((await owner.action(api.rentIntegrations.syncNow, {})).status).toBe('needs_review');
      expect((await tables(t)).tenants).toHaveLength(1);
      expect((await tables(t)).issues[0].message).toMatch(/already added in the app.*duplicate/);
      // a sheet-created tenant that staff then archive stays archived
      rows = [header, line({ 'Tenant ID': 'T9', Tenant: 'Zainab', Email: 'z@example.com', Property: '9 Beach Rd' })];
      await owner.action(api.rentIntegrations.syncNow, {});
      const zainab = (await owner.query(api.rent.workspace, {})).tenants.find((x) => x.name === 'Zainab')!;
      await owner.mutation(api.rent.archiveTenant, { id: zainab._id, archived: true });
      rows = [header, line({ 'Tenant ID': 'T9', Tenant: 'Zainab', Email: 'z@example.com', Property: '9 Beach Rd', WhatsApp: '08055554444' })];
      await owner.action(api.rentIntegrations.syncNow, {});
      expect((await tables(t)).tenants.find((x) => x.name === 'Zainab')).toMatchObject({ archived: true, whatsapp: '+2348033443794' });
    });
  });

  test('the scheduled sync does nothing while switched off, and a running sync blocks a second', async () => {
    const t = setup();
    const owner = await staff(t);
    await connected(t, owner, { syncEnabled: false });
    const calls = mockGoogle(() => [header, line()]);
    expect(await t.action(internal.rentIntegrations.syncScheduled, {})).toMatchObject({ status: 'disabled' });
    expect(calls).toHaveLength(0);
    await owner.mutation(api.rent.saveSettings, { ...settingsArgs, remindersEnabled: false, sheetId: SHEET_ID, syncEnabled: true });
    const settings = (await t.run((ctx) => ctx.db.query('rentSettings').first()))!;
    await t.run((ctx) => ctx.db.patch(settings._id, { syncRunningAt: Date.now(), syncToken: 'someone-else' }));
    expect(await owner.action(api.rentIntegrations.syncNow, {})).toMatchObject({ status: 'busy' });
    await expect(owner.mutation(api.rent.saveSettings, { ...settingsArgs, sheetId: SHEET_ID })).rejects.toThrow(/running sync/);
    vi.setSystemTime(new Date(Date.now() + 11 * 60000)); // a crashed run is taken over after ten minutes
    expect(await t.action(internal.rentIntegrations.syncScheduled, {})).toMatchObject({ status: 'complete' });
  });
});
