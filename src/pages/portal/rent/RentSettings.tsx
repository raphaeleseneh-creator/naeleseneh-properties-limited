import React, { useState } from 'react';
import { useAction, useMutation } from 'convex/react';
import { api } from '../../../../convex/_generated/api';
import { readableError } from '../../../lib/errors';
import { Card, Pill } from '../shared';
import { Button, Field, Input, inputClass, Note } from './ui';
import { EmptyList } from './RentLists';
import { prettyDateTime } from './helpers';
import type { Workspace } from './types';

type Mapped = keyof NonNullable<Workspace['settings']>['columnMapping'];
const columns: { key: Mapped; label: string; header: string; optional?: boolean }[] = [
  { key: 'landlordId', label: 'Landlord ID', header: 'Landlord ID' },
  { key: 'landlordName', label: 'Landlord name', header: 'Landlord' },
  { key: 'tenantId', label: 'Tenant ID', header: 'Tenant ID' },
  { key: 'tenantName', label: 'Tenant name', header: 'Tenant' },
  { key: 'email', label: 'Tenant email', header: 'Email' },
  { key: 'whatsapp', label: 'Tenant WhatsApp number', header: 'WhatsApp' },
  { key: 'property', label: 'Property / address', header: 'Property' },
  { key: 'amount', label: 'Rent amount', header: 'Rent amount' },
  { key: 'dueDate', label: 'Rent due date', header: 'Due date' },
  { key: 'paymentStatus', label: 'Payment status', header: 'Payment status' },
  { key: 'startDate', label: 'Tenancy start', header: '', optional: true },
  { key: 'endDate', label: 'Tenancy end', header: '', optional: true },
];
const tenantBody = 'Hello {{tenantName}}, rent of {{rentAmount}} for {{property}} is due on {{dueDate}}.';
const officeBody = 'Reminder for {{tenantName}}: rent of {{rentAmount}} for {{property}} is due on {{dueDate}}.';
const variables = ['{{tenantName}}', '{{property}}', '{{rentAmount}}', '{{dueDate}}'];

function Readiness({ name, status, children }: { name: string; status: Workspace['integrations']['email']; children: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 py-4">
      <div className="min-w-0 flex-1 basis-64">
        <p className="font-bold">{name}</p>
        <p className="mt-1 text-sm text-slate-600 break-words">{children}</p>
        {!status.configured && status.missing.length > 0 && (
          <p className="mt-1 text-sm text-slate-700 break-words">Still needed: <span className="font-mono text-xs">{status.missing.join(', ')}</span></p>
        )}
        {!status.configured && status.problem && <p className="mt-1 text-sm text-amber-900">{status.problem}</p>}
      </div>
      <Pill tone={status.configured ? 'green' : 'amber'}>{status.configured ? 'Configured' : 'Not configured'}</Pill>
    </li>
  );
}

export default function RentSettings({ data }: { data: Workspace }) {
  const save = useMutation(api.rent.saveSettings);
  const sync = useAction(api.rentIntegrations.syncNow);
  const resolve = useMutation(api.rent.resolveSyncIssue);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [showClosed, setShowClosed] = useState(false);
  const settings = data.settings;
  const openIssues = data.syncIssues.filter((issue) => issue.status === 'open');
  const closedIssues = data.syncIssues.filter((issue) => issue.status !== 'open');

  async function run(action: () => Promise<string | void>, success: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      setNotice((await action()) || success);
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }

  async function syncNow() {
    const result = await sync({});
    if (result.status === 'failed') throw new Error(result.message);
    return result.message;
  }

  return (
    <div className="space-y-5">
      {error && <Note error>{error}</Note>}
      {notice && <Note>{notice}</Note>}

      <Card className="p-5">
        <h2 className="font-extrabold">Delivery readiness</h2>
        <p className="mt-1 text-sm text-slate-600">
          Reminders are only ever reported as sent when the provider accepted them. Anything that cannot be delivered is
          recorded as “not configured, not sent”.
        </p>
        <ul className="divide-y divide-slate-100">
          <Readiness name="Email (Resend)" status={data.integrations.email}>
            Sends the tenant reminder and the office notification from the company sender address.
          </Readiness>
          <Readiness name="WhatsApp Business Platform" status={data.integrations.whatsapp}>
            Sends the tenant reminder with an approved message template.
            {settings?.whatsappTemplate ? '' : ' An approved template name must also be entered below.'}
          </Readiness>
          <Readiness name="Google Sheets (read-only)" status={data.integrations.sheets}>
            Imports landlords, tenants and rent from your spreadsheet. The app never writes to the sheet.
          </Readiness>
        </ul>
      </Card>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const text = (key: string) => String(f.get(key) ?? '').trim();
          const columnMapping = Object.fromEntries(columns.map(({ key }) => [key, text(`column-${key}`)])) as Record<Mapped, string>;
          void run(
            async () => {
              await save({
                officeEmail: text('officeEmail'), sendTime: text('sendTime'), remindersEnabled: f.has('remindersEnabled'),
                emailSubject: text('emailSubject'), emailBody: text('emailBody'), officeSubject: text('officeSubject'), officeBody: text('officeBody'),
                whatsappTemplate: text('whatsappTemplate'), whatsappLanguage: text('whatsappLanguage'),
                sheetId: text('sheetId'), sheetRange: text('sheetRange'), syncEnabled: f.has('syncEnabled'), columnMapping,
              });
            },
            'Settings saved.',
          );
        }}
        className="space-y-5"
      >
        <fieldset disabled={busy} className="space-y-5">
          <Card className="p-5 space-y-4">
            <h2 className="font-extrabold">Reminder schedule</h2>
            <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
              <input type="checkbox" name="remindersEnabled" defaultChecked={settings?.remindersEnabled ?? false} className="size-5" />
              Send automated reminders
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Office notification email" name="officeEmail" type="email" defaultValue={settings?.officeEmail ?? ''} />
              <Input label="Daily send time (Africa/Lagos)" name="sendTime" type="time" required defaultValue={settings?.sendTime ?? '09:00'} />
            </div>
            <p className="text-sm text-slate-600">
              Every unpaid rent is reminded one calendar month, 14 days and 7 days before its due date. If the due date does not exist
              in the month before (for example 31 March), that month’s last day is used instead. Paying a rent stops its remaining
              reminders.
            </p>
          </Card>

          <Card className="p-5 space-y-4">
            <h2 className="font-extrabold">Message templates</h2>
            <p className="text-sm text-slate-600">
              Available fields:{' '}
              {variables.map((name) => (
                <code key={name} className="mr-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-xs">{name}</code>
              ))}
            </p>
            <Input label="Tenant email subject" name="emailSubject" required defaultValue={settings?.emailSubject ?? 'Rent reminder: {{property}}'} />
            <Field label="Tenant email message">
              <textarea className={inputClass} rows={6} name="emailBody" required defaultValue={settings?.emailBody ?? tenantBody} />
            </Field>
            <Input label="Office email subject" name="officeSubject" required defaultValue={settings?.officeSubject ?? 'Rent reminder: {{tenantName}}'} />
            <Field label="Office email message">
              <textarea className={inputClass} rows={5} name="officeBody" required defaultValue={settings?.officeBody ?? officeBody} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Approved WhatsApp template name" name="whatsappTemplate" defaultValue={settings?.whatsappTemplate ?? ''} placeholder="rent_reminder" />
              <Input label="WhatsApp template language" name="whatsappLanguage" required defaultValue={settings?.whatsappLanguage ?? 'en'} />
            </div>
            <p className="text-sm text-slate-600">
              WhatsApp only delivers messages from templates that Meta has approved, so its wording is edited in WhatsApp Manager, not
              here. The template must have four body variables, in this order: {'{{1}}'} tenant name, {'{{2}}'} property, {'{{3}}'} rent
              amount, {'{{4}}'} due date.
            </p>
          </Card>

          <Card className="p-5 space-y-4">
            <h2 className="font-extrabold">Google Sheets import</h2>
            <label className="flex min-h-11 items-center gap-3 text-sm font-semibold">
              <input type="checkbox" name="syncEnabled" defaultChecked={settings?.syncEnabled ?? false} className="size-5" />
              Sync the sheet automatically every 15 minutes
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Spreadsheet ID" name="sheetId" defaultValue={settings?.sheetId ?? ''} placeholder="The long ID from the sheet’s web address" />
              <Input label="Tab and range" name="sheetRange" required defaultValue={settings?.sheetRange ?? 'Rent!A1:Z1000'} />
            </div>
            <p className="text-sm text-slate-600">
              Type each column’s header exactly as it appears in row 1 of the sheet. The sheet needs a stable <strong>Landlord ID</strong> and
              a stable <strong>Tenant ID</strong> column so a re-sync updates the same record instead of adding a duplicate. Write dates as
              YYYY-MM-DD and the payment status as Paid or Unpaid.
            </p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {columns.map(({ key, label, header, optional }) => (
                <Input
                  key={key}
                  label={`${label} column${optional ? ' (optional)' : ''}`}
                  name={`column-${key}`}
                  required={!optional}
                  defaultValue={settings?.columnMapping?.[key] ?? header}
                />
              ))}
            </div>
          </Card>
          <Button type="submit">{busy ? 'Working…' : 'Save settings'}</Button>
        </fieldset>
      </form>

      <Card className="p-5 space-y-3">
        <h2 className="font-extrabold">Sheet sync status</h2>
        <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
          <dt className="font-semibold text-slate-700">Last completed</dt>
          <dd className="text-slate-700">{settings?.lastSyncedAt ? prettyDateTime(settings.lastSyncedAt) : 'Never'}</dd>
          <dt className="font-semibold text-slate-700">Last result</dt>
          <dd className="text-slate-700 break-words">{settings?.syncSummary ?? 'Nothing imported yet'}</dd>
          <dt className="font-semibold text-slate-700">Now</dt>
          <dd className="text-slate-700">{settings?.syncRunningAt ? 'A sync is running' : settings?.syncEnabled ? 'Automatic sync is on' : 'Automatic sync is off'}</dd>
        </dl>
        {settings?.syncError && <Note error>Last sync failed: {settings.syncError}</Note>}
        <div className="flex flex-wrap items-center gap-3">
          <Button
            secondary
            disabled={busy || Boolean(settings?.syncRunningAt) || !data.integrations.sheets.configured || !settings?.sheetId}
            onClick={() => void run(syncNow, 'Sync finished.')}
          >
            {busy ? 'Working…' : 'Sync now'}
          </Button>
          <span className="text-xs text-slate-600">
            {!data.integrations.sheets.configured
              ? 'Google credentials are not configured yet.'
              : !settings?.sheetId
                ? 'Save a spreadsheet ID first.'
                : 'Save changed settings before syncing.'}
          </span>
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="font-extrabold">Rows that need review</h2>
        <p className="mt-1 text-sm text-slate-600">
          Rows with a problem are skipped in full, never half-applied, and listed here. Fix the sheet or the record, then they clear on the
          next sync. Acknowledging only closes the item; it comes back if that row of the sheet changes and is still wrong.
        </p>
        {openIssues.length ? (
          <ul className="divide-y divide-slate-100">
            {openIssues.map((issue) => (
              <li key={issue._id} className="space-y-2 py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm font-bold">Sheet row {issue.rowNumber}</p>
                  <Pill tone="amber">Needs review</Pill>
                </div>
                <p className="text-sm text-slate-800 break-words">{issue.message}</p>
                <Button secondary disabled={busy} onClick={() => void run(async () => { await resolve({ id: issue._id }); }, 'Marked as reviewed.')}>
                  Acknowledge
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyList>No rows need review.</EmptyList>
        )}
        {closedIssues.length > 0 && (
          <div className="border-t border-slate-100 pt-3">
            <Button secondary aria-expanded={showClosed} onClick={() => setShowClosed((open) => !open)}>
              {showClosed ? 'Hide' : 'Show'} reviewed items ({closedIssues.length})
            </Button>
            {showClosed && (
              <ul className="mt-2 divide-y divide-slate-100">
                {closedIssues.map((issue) => (
                  <li key={issue._id} className="py-3 text-sm text-slate-600 break-words">Row {issue.rowNumber}: {issue.message}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Card>

      <Card className="p-5 space-y-3">
        <h2 className="font-extrabold">How sync conflicts are handled</h2>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-700">
          <li>The sheet is read-only input. Records match by the Landlord ID and Tenant ID columns, never by name.</li>
          <li>Records nobody has edited in this workspace follow the sheet.</li>
          <li>Records edited here are never overwritten. A row that disagrees with them is held back whole and listed above.</li>
          <li>Payments are only recorded here. A “Paid” cell never marks rent paid, and a paid or manually set rental period is never changed by the sheet.</li>
          <li>A new due date for a tenant who owes nothing becomes the next rental period. If something is still unpaid, the row waits for review.</li>
          <li>Rows removed from the sheet are never deleted here. Archive them here instead.</li>
        </ul>
      </Card>

      <Card className="p-5 space-y-3">
        <h2 className="font-extrabold">Administrator setup</h2>
        <p className="text-sm text-slate-600">
          Credentials are set once on the backend deployment and are never typed into this workspace. The full step-by-step guide is in
          <code className="mx-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs">docs/RENT_MANAGEMENT.md</code>.
        </p>
        <ul className="list-disc space-y-2 pl-5 text-sm text-slate-700 break-words">
          <li><strong>Email:</strong> <span className="font-mono text-xs">RENT_RESEND_API_KEY</span> and <span className="font-mono text-xs">RENT_SENDER_EMAIL</span> (or the sign-in email settings <span className="font-mono text-xs">RESEND_API_KEY</span> and <span className="font-mono text-xs">SENDER_EMAIL</span>, which are used when these are not set)</li>
          <li><strong>WhatsApp:</strong> <span className="font-mono text-xs">RENT_WHATSAPP_TOKEN</span>, <span className="font-mono text-xs">RENT_WHATSAPP_PHONE_ID</span>, <span className="font-mono text-xs">RENT_WHATSAPP_API_VERSION</span></li>
          <li><strong>Google Sheets:</strong> <span className="font-mono text-xs">RENT_GOOGLE_SERVICE_ACCOUNT_EMAIL</span>, <span className="font-mono text-xs">RENT_GOOGLE_PRIVATE_KEY</span>, then share the sheet with that service account address as a Viewer</li>
        </ul>
      </Card>
    </div>
  );
}
