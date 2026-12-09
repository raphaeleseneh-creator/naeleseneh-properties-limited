import React, { useState } from 'react';
import { useQuery } from 'convex/react';
import { api } from '../../../../convex/_generated/api';
import type { Id } from '../../../../convex/_generated/dataModel';
import { Card, Pill } from '../shared';
import { Button } from './ui';
import { EmptyList } from './RentLists';
import {
  channelLabel, prettyDate, prettyDateTime, reminderStatusLabel, reminderStatusMeta, upcomingReminders,
} from './helpers';
import type { Reminder, Tenant, Workspace } from './types';

function AttemptHistory({ id }: { id: Id<'rentReminders'> }) {
  const attempts = useQuery(api.rent.reminderAttempts, { id });
  if (!attempts) return <p className="text-xs text-slate-500">Loading attempt history…</p>;
  return (
    <ol className="space-y-1 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
      {attempts.map((attempt) => (
        <li key={attempt._id} className="break-words">
          Attempt {attempt.attempt} · {prettyDateTime(attempt.attemptedAt)} · {reminderStatusLabel(attempt.status)}
          {attempt.error ? ` · ${attempt.error}` : ''}
        </li>
      ))}
    </ol>
  );
}

function LogRow({ reminder, tenant, canRetry, busy, onRetry }: {
  reminder: Reminder; tenant?: Tenant; canRetry: boolean; busy: boolean; onRetry: (id: Id<'rentReminders'>) => void;
}) {
  const [history, setHistory] = useState(false);
  const meta = reminderStatusMeta[reminder.status];
  const stage = reminder.stage === 'month' ? 'One calendar month before' : reminder.stage === '14days' ? '14 days before' : '7 days before';
  return (
    <li className="space-y-2 py-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-bold break-words">{tenant?.name ?? 'Unavailable tenant'}</p>
          <p className="text-sm text-slate-600">
            {channelLabel[reminder.channel] ?? reminder.channel} · {stage} · scheduled {prettyDate(reminder.scheduledDate)}
          </p>
        </div>
        <Pill tone={meta?.tone ?? 'slate'}>{reminderStatusLabel(reminder.status)}</Pill>
      </div>
      {reminder.error && <p className="text-sm text-rose-800 break-words">{reminder.error}</p>}
      <p className="text-xs text-slate-500 break-words">
        {reminder.attemptedAt ? `Attempt ${reminder.attempt} · ${prettyDateTime(reminder.attemptedAt)}` : 'Not attempted'}
        {reminder.providerId ? ` · Provider reference ${reminder.providerId}` : ''}
      </p>
      <div className="flex flex-wrap gap-2">
        {canRetry && (
          <Button secondary disabled={busy} onClick={() => onRetry(reminder._id)}>Retry reminder</Button>
        )}
        {reminder.attempt > 0 && (
          <Button secondary aria-expanded={history} onClick={() => setHistory((open) => !open)}>
            {history ? 'Hide attempt history' : 'Attempt history'}
          </Button>
        )}
      </div>
      {history && <AttemptHistory id={reminder._id} />}
    </li>
  );
}

export function RentReminders({ data, tenantOf, tenantMatches, inDates, status, busy, onRetry, onOpenSettings }: {
  data: Workspace;
  tenantOf: (periodId: string) => Tenant | undefined;
  tenantMatches: (tenant: Tenant | undefined) => boolean;
  inDates: (date: string) => boolean;
  status: string;
  busy: boolean;
  onRetry: (id: Id<'rentReminders'>) => void;
  onOpenSettings: () => void;
}) {
  const settings = data.settings;
  const periodStatus = new Map(data.periods.map((period) => [period._id as string, period.status]));
  const logged = new Set(data.reminders.map((reminder) => `${reminder.periodId}:${reminder.stage}`));
  const schedule = upcomingReminders(
    data.periods.filter((period) => {
      const tenant = tenantOf(period._id);
      return tenant && !tenant.archived && tenantMatches(tenant) && inDates(period.dueDate);
    }),
    data.today,
    (periodId, stage) => logged.has(`${periodId}:${stage}`),
  );
  const log = data.reminders
    .filter((reminder) => tenantMatches(tenantOf(reminder.periodId)) && inDates(reminder.scheduledDate) && (status === 'all' || reminder.status === status))
    .sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate) || b._creationTime - a._creationTime);

  return (
    <>
      <Card className="p-5">
        <h2 className="font-extrabold">Upcoming reminders</h2>
        <p className="mt-1 text-sm text-slate-600">
          Each unpaid rent gets a reminder one calendar month before, 14 days before and 7 days before its due date, by tenant email,
          tenant WhatsApp and an office email.{' '}
          {settings?.remindersEnabled
            ? `They go out from ${settings.sendTime} (Africa/Lagos) on the scheduled day.`
            : 'Automated reminders are switched off, so none of these will be sent until they are enabled in Settings.'}
        </p>
        {!settings?.remindersEnabled && (
          <div className="mt-3"><Button secondary onClick={onOpenSettings}>Open reminder settings</Button></div>
        )}
        {schedule.length ? (
          <ul className="mt-2 divide-y divide-slate-100">
            {schedule.slice(0, 40).map((entry) => {
              const tenant = tenantOf(entry.periodId);
              return (
                <li key={`${entry.periodId}:${entry.stage}`} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <span className="min-w-0 flex-1 basis-56">
                    <span className="block font-bold break-words">{tenant?.name}</span>
                    <span className="block text-slate-600 break-words">{tenant?.property} · rent due {prettyDate(entry.dueDate)}</span>
                  </span>
                  <span className="sm:text-right">
                    <span className="block font-semibold">{prettyDate(entry.date)}</span>
                    <span className="block text-xs text-slate-600">{entry.stageLabel}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <EmptyList>No reminders are scheduled in the next two months.</EmptyList>
        )}
        {schedule.length > 40 && <p className="text-xs text-slate-500">Showing the next 40 of {schedule.length}.</p>}
      </Card>

      <Card className="p-5">
        <h2 className="font-extrabold">Reminder delivery log</h2>
        <p className="mt-1 text-sm text-slate-600">
          Every attempt is recorded here. “Accepted by provider” means the email or WhatsApp service took the message; it does not
          confirm the tenant received it. “Not configured, not sent” means nothing left the system. “Delivery unknown” needs a manual
          check in the provider’s dashboard so the tenant is not messaged twice. Only today’s failed or unconfigured reminders can be retried.
        </p>
        {log.length ? (
          <ul className="divide-y divide-slate-100">
            {log.map((reminder) => {
              const tenant = tenantOf(reminder.periodId);
              const retryable = ['failed', 'not_configured'].includes(reminder.status)
                && reminder.scheduledDate === data.today
                && periodStatus.get(reminder.periodId) === 'unpaid'
                && !tenant?.archived;
              return <LogRow key={reminder._id} reminder={reminder} tenant={tenant} canRetry={Boolean(retryable)} busy={busy} onRetry={onRetry} />;
            })}
          </ul>
        ) : (
          <EmptyList>
            {data.reminders.length ? 'No reminders match these filters.' : 'No reminders have been attempted yet. They appear here once the first one is due.'}
          </EmptyList>
        )}
      </Card>
    </>
  );
}
