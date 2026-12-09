// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { ConvexError } from 'convex/values';
import { getFunctionName } from 'convex/server';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import RentWorkspace from '../src/pages/portal/rent/RentWorkspace';

const state = vi.hoisted(() => ({
  workspace: undefined as any,
  throwOnQuery: undefined as unknown,
  calls: [] as { name: string; args: any }[],
  failWith: undefined as unknown,
  attempts: [] as any[],
}));

vi.mock('convex/react', () => {
  const call = (ref: any) => async (args: any) => {
    const name = getFunctionName(ref);
    state.calls.push({ name, args });
    if (state.failWith) throw state.failWith;
    return name === 'rentIntegrations:syncNow' ? { status: 'complete', message: '3 rows read: 3 added.' } : 'id';
  };
  return {
    useQuery: (ref: any) => {
      if (state.throwOnQuery) throw state.throwOnQuery;
      return getFunctionName(ref) === 'rent:reminderAttempts' ? state.attempts : state.workspace;
    },
    useMutation: (ref: any) => call(ref),
    useAction: (ref: any) => call(ref),
  };
});

const TODAY = '2027-03-10';
const base = { _creationTime: 1 };
const notReady = (...missing: string[]) => ({ configured: false, missing, problem: undefined });
function fixture(overrides: Record<string, unknown> = {}) {
  return {
    today: TODAY, truncated: false, settings: null,
    integrations: { email: notReady('RENT_RESEND_API_KEY', 'RENT_SENDER_EMAIL'), whatsapp: notReady('RENT_WHATSAPP_TOKEN'), sheets: notReady('RENT_GOOGLE_PRIVATE_KEY') },
    landlords: [
      { ...base, _id: 'L1', name: 'Chief Obi', email: 'obi@example.com', phone: '+2348031112222', notes: '', archived: false, updatedAt: 1 },
      { ...base, _id: 'L2', name: 'Mrs Bello', email: '', phone: '', notes: '', archived: false, updatedAt: 1 },
      { ...base, _id: 'L3', name: 'Retired Landlord', email: '', phone: '', notes: '', archived: true, updatedAt: 1 },
    ],
    tenants: [
      { ...base, _id: 'T1', name: 'Ada Okafor', email: 'ada@example.com', whatsapp: '+2348033443794', property: '12 Admiralty Way', landlordId: 'L1', startDate: '2026-04-01', endDate: '2027-03-31', notes: '', archived: false, updatedAt: 1 },
      { ...base, _id: 'T2', name: 'Bayo Adeyemi', email: 'bayo@example.com', whatsapp: '+2348022222222', property: '4 Palm Close', landlordId: 'L1', startDate: '', endDate: '', notes: '', archived: false, updatedAt: 1 },
      { ...base, _id: 'T3', name: 'Chidi Eze', email: 'chidi@example.com', whatsapp: '+2348055555555', property: '9 Beach Road', landlordId: 'L2', startDate: '', endDate: '', notes: '', archived: false, updatedAt: 1 },
      { ...base, _id: 'T4', name: 'Archived Tenant', email: 'old@example.com', whatsapp: '+2348066666666', property: '1 Old Street', landlordId: 'L1', startDate: '', endDate: '', notes: '', archived: true, updatedAt: 1 },
    ],
    periods: [
      { ...base, _id: 'P1', tenantId: 'T1', dueDate: '2027-03-17', amount: 1500000, status: 'unpaid', updatedAt: 1 }, // due soon
      { ...base, _id: 'P2', tenantId: 'T2', dueDate: '2027-03-01', amount: 800000, status: 'unpaid', updatedAt: 1 }, // overdue
      { ...base, _id: 'P3', tenantId: 'T3', dueDate: '2027-05-20', amount: 1200000, status: 'unpaid', updatedAt: 1 }, // upcoming, not soon
      { ...base, _id: 'P4', tenantId: 'T3', dueDate: '2026-05-20', amount: 1000000, status: 'paid', updatedAt: 1 },
    ],
    payments: [{ ...base, _id: 'PAY1', periodId: 'P4', tenantId: 'T3', amount: 900000, paymentDate: '2026-05-18', recordedBy: 'U1' }],
    reminders: [
      { ...base, _id: 'R1', periodId: 'P1', stage: '7days', channel: 'email', scheduledDate: TODAY, status: 'not_configured', attempt: 1, attemptedAt: 1, error: 'Email is not configured. Nothing was sent.', updatedAt: 1 },
      { ...base, _id: 'R2', periodId: 'P1', stage: '7days', channel: 'whatsapp', scheduledDate: TODAY, status: 'failed', attempt: 1, attemptedAt: 1, error: 'Provider answered HTTP 400.', updatedAt: 1 },
      { ...base, _id: 'R3', periodId: 'P1', stage: '7days', channel: 'office', scheduledDate: TODAY, status: 'accepted', providerId: 'em_1', attempt: 1, attemptedAt: 1, updatedAt: 1 },
    ],
    syncIssues: [{ ...base, _id: 'I1', rowNumber: 7, message: 'Conflict: this tenant is archived in the app. Nothing from this row was applied.', status: 'open', createdAt: 1, sheetId: 's', key: 'k' }],
    ...overrides,
  };
}

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  // jsdom has no <dialog> modal support; the browsers staff use do.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.setAttribute('open', ''); };
  state.workspace = fixture();
  state.throwOnQuery = undefined;
  state.failWith = undefined;
  state.calls = [];
  state.attempts = [];
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

const render = () => act(async () => root.render(<RentWorkspace />));
const text = () => container.textContent ?? '';
const buttons = () => Array.from(container.querySelectorAll<HTMLButtonElement>('button'));
const button = (label: string | RegExp, within: ParentNode = container) =>
  Array.from(within.querySelectorAll<HTMLButtonElement>('button')).find((b) => (typeof label === 'string' ? b.textContent === label : label.test(b.textContent ?? '')))!;
const click = (el: HTMLElement) => act(async () => el.click());
const tab = (name: string) => click(container.querySelector<HTMLButtonElement>(`nav[aria-label="Rent Management sections"] button:nth-child(${['Dashboard', 'Landlords', 'Tenants', 'Rent Payments', 'Reminders', 'Settings'].indexOf(name) + 1})`)!);
const kpi = (label: string) => Array.from(container.querySelectorAll('p')).find((p) => p.textContent === label)!.nextElementSibling!.textContent;
function setValue(el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, value: string) {
  const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
}
const field = (name: string) => container.querySelector<HTMLInputElement>(`dialog [name="${name}"]`)!;
const submit = (form: HTMLFormElement) => act(async () => form.requestSubmit());

test('shows a loading state, then the dashboard counts', async () => {
  state.workspace = undefined;
  await render();
  expect(text()).toContain('Loading rent records');
  state.workspace = fixture();
  await render();
  expect(kpi('Landlords')).toBe('2');
  expect(kpi('Tenants')).toBe('3');
  expect(kpi('Rent due soon')).toBe('1');
  expect(kpi('Overdue')).toBe('1');
  expect(kpi('Paid')).toBe('1');
  expect(text()).toContain('Overdue rent · ₦800,000.00');
  expect(text()).toContain('Bayo Adeyemi');
  expect(text()).toContain('9 days overdue');
  expect(text()).toContain('Due in 7 days');
  expect(text()).toContain('Recent payments');
  expect(text()).not.toContain('Archived Tenant');
});

test('says plainly that reminders cannot be delivered yet', async () => {
  await render();
  expect(text()).toContain('Reminders are not fully set up');
  expect(text()).toContain('Automated reminders are switched off');
  expect(text()).toContain('Delivery by email and WhatsApp is not configured');
  expect(text()).toContain('no message leaves the system');
  state.workspace = fixture({
    settings: { remindersEnabled: true, sendTime: '09:00', officeEmail: 'o@example.com' },
    integrations: { email: { configured: true, missing: [] }, whatsapp: { configured: true, missing: [] }, sheets: { configured: true, missing: [] } },
  });
  await render();
  expect(text()).not.toContain('Reminders are not fully set up');
});

test('a first-time workspace explains how to start instead of showing empty lists', async () => {
  state.workspace = fixture({ landlords: [], tenants: [], periods: [], payments: [], reminders: [], syncIssues: [] });
  await render();
  expect(text()).toContain('No rent records yet');
  await click(button('Add a landlord'));
  expect(text()).toContain('No landlords yet');
});

test('search and filters narrow the counts and the lists', async () => {
  await render();
  const search = container.querySelector<HTMLInputElement>('input[placeholder="Name, property, email…"]')!;
  await act(async () => setValue(search, 'ada'));
  expect(kpi('Tenants')).toBe('1');
  expect(kpi('Overdue')).toBe('0');
  expect(kpi('Rent due soon')).toBe('1');
  expect(text()).not.toContain('Bayo Adeyemi');
  await click(button('Clear filters'));
  expect(kpi('Tenants')).toBe('3');
  const landlord = Array.from(container.querySelectorAll('select')).find((s) => s.textContent?.includes('All landlords'))!;
  await act(async () => setValue(landlord, 'L2'));
  expect(kpi('Tenants')).toBe('1');
  expect(text()).toContain('Chidi Eze');
  expect(text()).not.toContain('Ada Okafor');
  await click(button('Clear filters'));
  const status = Array.from(container.querySelectorAll('select')).find((s) => s.textContent?.includes('All statuses'))!;
  await act(async () => setValue(status, 'overdue'));
  expect(text()).toContain('Bayo Adeyemi');
  expect(text()).not.toContain('Due in 7 days');
});

test('on a phone the filters sit behind a button that says how many are active', async () => {
  await render();
  const toggle = () => button(/Search and filters/);
  expect(toggle().getAttribute('aria-expanded')).toBe('false');
  expect(toggle().textContent).toBe('Search and filters');
  await click(toggle());
  expect(toggle().getAttribute('aria-expanded')).toBe('true');
  await act(async () => setValue(container.querySelector<HTMLInputElement>('input[placeholder="Name, property, email…"]')!, 'ada'));
  expect(toggle().textContent).toBe('Search and filters · 1 active');
  await click(button('Clear filters'));
  expect(toggle().textContent).toBe('Search and filters');
});

test('a paid rent says when it was paid and how much was received, and a tenant card does not repeat the tenant', async () => {
  await render();
  await tab('Rent Payments');
  expect(text()).toContain('Paid Mon, 18 May 2026 · ₦900,000.00 received');
  await tab('Tenants');
  const card = Array.from(container.querySelectorAll('h3')).find((h) => h.textContent?.startsWith('Chidi Eze'))!.closest('section')!;
  expect(card.textContent).toContain('Paid Mon, 18 May 2026 · ₦900,000.00 received');
  expect(card.textContent!.match(/Chidi Eze/g)).toHaveLength(1); // the heading only: the rent rows below it are his already
});

test('an empty dashboard list says so plainly, and only blames the filters when some are on', async () => {
  state.workspace = fixture({ periods: fixture().periods.filter((p: { _id: string }) => p._id !== 'P2') }); // nothing overdue
  await render();
  expect(text()).toContain('Nothing is overdue.');
  await act(async () => setValue(container.querySelector<HTMLInputElement>('input[placeholder="Name, property, email…"]')!, 'zzz'));
  expect(text()).toContain('No records match these filters.');
  expect(text()).not.toContain('Nothing is overdue.');
});

test('landlords show their tenants and where each one stands', async () => {
  await render();
  await tab('Landlords');
  expect(text()).toContain('Chief Obi');
  expect(text()).toContain('Tenants · 2'); // the archived tenant is hidden until asked for
  expect(text()).toContain('Due in 7 days');
  expect(text()).toContain('9 days overdue');
  expect(text()).toContain('Due in 71 days'); // Mrs Bello's tenant has one paid rent in the past and one still ahead
});

test('marking rent paid needs the amount, the date and a confirmation, and says what it did', async () => {
  await render();
  const overdueCard = Array.from(container.querySelectorAll('h3')).find((h) => h.textContent?.startsWith('Overdue rent'))!.closest('section')!;
  await click(button('Mark paid', overdueCard));
  const dialog = container.querySelector('dialog')!;
  expect(dialog.textContent).toContain('Record payment and settle period');
  expect(field('amount').value).toBe('800000');
  expect(field('paymentDate').value).toBe(TODAY);
  expect(field('paymentDate').max).toBe(TODAY);
  const form = dialog.querySelector('form')!;
  await submit(form); // the confirmation box is still empty
  expect(state.calls).toHaveLength(0);
  await act(async () => { dialog.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click(); });
  await act(async () => setValue(field('amount'), '750000'));
  await submit(form);
  expect(state.calls).toEqual([{ name: 'rent:markPaid', args: { periodId: 'P2', amount: 750000, paymentDate: TODAY } }]);
  expect(container.querySelector('dialog')).toBeNull();
  expect(text()).toContain('remaining reminders are stopped');
});

test('a refused save shows the reason and keeps the form open', async () => {
  await render();
  await click(button('Mark paid'));
  state.failWith = new ConvexError('Payment date cannot be in the future');
  await act(async () => { container.querySelector<HTMLInputElement>('dialog input[type="checkbox"]')!.click(); });
  await submit(container.querySelector('dialog form')!);
  const alert = container.querySelector('dialog [role="alert"]')!;
  expect(alert.textContent).toBe('Payment date cannot be in the future');
  expect(container.querySelector('dialog')).not.toBeNull();
});

test('a new tenant is added together with the first rent to track', async () => {
  await render();
  await tab('Tenants');
  await click(button('Add tenant'));
  const dialog = container.querySelector('dialog')!;
  expect(dialog.textContent).toContain('The first rent to track');
  for (const [name, value] of Object.entries({
    name: 'Dayo Bakare', email: 'dayo@example.com', whatsapp: '08011223344', property: '2 Lake View', landlordId: 'L2', firstDueDate: '2027-09-01', firstAmount: '950000',
  })) await act(async () => setValue(field(name), value));
  await submit(dialog.querySelector('form')!);
  expect(state.calls).toEqual([{
    name: 'rent:saveTenant',
    args: { id: undefined, name: 'Dayo Bakare', email: 'dayo@example.com', whatsapp: '08011223344', property: '2 Lake View', landlordId: 'L2', startDate: '', endDate: '', notes: '', firstDueDate: '2027-09-01', firstAmount: 950000 },
  }]);
  expect(text()).toContain('Tenant added with their first rental period');
});

test('editing a tenant does not ask for a first rent, and tenancy dates are optional', async () => {
  await render();
  await tab('Tenants');
  await click(button('Edit', container.querySelectorAll('h3')[1].closest('section')!));
  const dialog = container.querySelector('dialog')!;
  expect(dialog.textContent).not.toContain('The first rent to track');
  expect(field('startDate').required).toBe(false);
  expect(field('endDate').required).toBe(false);
});

test('a tenant cannot be added before there is an active landlord', async () => {
  state.workspace = fixture({ landlords: fixture().landlords.slice(2), tenants: [], periods: [] });
  await render();
  await tab('Tenants');
  expect(button('Add tenant').disabled).toBe(true);
  expect(text()).toContain('Add an active landlord before creating a tenant');
});

test('the reminder page lists what is coming and every attempt, and only offers retries that are allowed', async () => {
  await render();
  await tab('Reminders');
  expect(text()).toContain('Upcoming reminders');
  expect(text()).toContain('14 days before'); // P1 is due in 7 days, so its 7-day stage was logged but the rest is still ahead
  expect(text()).toContain('Not configured, not sent');
  expect(text()).toContain('Accepted by provider');
  expect(text()).toContain('Failed');
  expect(text()).toContain('Provider reference em_1');
  const retries = buttons().filter((b) => b.textContent === 'Retry reminder');
  expect(retries).toHaveLength(2); // the accepted one cannot be retried
  await click(retries[0]);
  expect(state.calls).toEqual([{ name: 'rent:retryReminder', args: { id: 'R1' } }]);
  state.attempts = [{ _id: 'A1', attempt: 1, status: 'not_configured', attemptedAt: 1, error: 'Email is not configured. Nothing was sent.' }];
  await click(buttons().find((b) => b.textContent === 'Attempt history')!);
  expect(text()).toContain('Attempt 1');
});

test('settings show what is missing, how conflicts are handled, and let staff review sheet problems', async () => {
  await render();
  await tab('Settings');
  expect(text()).toContain('Delivery readiness');
  expect(text().match(/Not configured/g)!.length).toBeGreaterThanOrEqual(3);
  expect(text()).toContain('RENT_RESEND_API_KEY, RENT_SENDER_EMAIL');
  expect(text()).toContain('How sync conflicts are handled');
  expect(text()).toContain('A “Paid” cell never marks rent paid');
  expect(text()).toContain('Never');
  expect(button(/Sync now/).disabled).toBe(true);
  expect(text()).toContain('Google credentials are not configured yet');
  expect(text()).toContain('Sheet row 7');
  await click(button('Acknowledge'));
  expect(state.calls).toEqual([{ name: 'rent:resolveSyncIssue', args: { id: 'I1' } }]);
});

test('saving settings sends the schedule, templates and column mapping', async () => {
  await render();
  await tab('Settings');
  const form = container.querySelector<HTMLFormElement>('form')!;
  await act(async () => setValue(form.querySelector<HTMLInputElement>('[name="officeEmail"]')!, 'office@example.com'));
  await act(async () => { form.querySelector<HTMLInputElement>('[name="remindersEnabled"]')!.click(); });
  await submit(form);
  expect(state.calls).toHaveLength(1);
  expect(state.calls[0].name).toBe('rent:saveSettings');
  expect(state.calls[0].args).toMatchObject({
    officeEmail: 'office@example.com', sendTime: '09:00', remindersEnabled: true, whatsappLanguage: 'en', sheetRange: 'Rent!A1:Z1000', syncEnabled: false,
    emailBody: expect.stringContaining('{{tenantName}}'),
    columnMapping: { landlordId: 'Landlord ID', tenantId: 'Tenant ID', amount: 'Rent amount', dueDate: 'Due date', startDate: '', endDate: '' },
  });
  expect(text()).toContain('Settings saved.');
});

test('a sync reports what it did, or why it could not', async () => {
  state.workspace = fixture({
    settings: { remindersEnabled: false, sendTime: '09:00', officeEmail: '', sheetId: 'abc', sheetRange: 'Rent!A1:Z1000', syncEnabled: true, whatsappTemplate: '', whatsappLanguage: 'en', emailSubject: 's', emailBody: 'b', officeSubject: 's', officeBody: 'b', columnMapping: {} },
    integrations: { email: notReady(), whatsapp: notReady(), sheets: { configured: true, missing: [] } },
  });
  await render();
  await tab('Settings');
  await click(button('Sync now'));
  expect(text()).toContain('3 rows read: 3 added.');
});

test('a failure to load is explained rather than shown as a blank screen', async () => {
  state.throwOnQuery = new Error('[CONVEX Q(rent:workspace)] Uncaught Error: Not authorized\n  at handler (../convex/lib.ts:1:1)');
  const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
  await render();
  spy.mockRestore();
  expect(text()).toContain('Unable to load Rent Management: Not authorized');
  expect(button('Try again')).toBeDefined();
});
