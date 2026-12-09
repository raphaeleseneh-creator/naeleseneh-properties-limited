import React, { useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import type { Id } from '../../../../convex/_generated/dataModel';
import { api } from '../../../../convex/_generated/api';
import { Building2, ChevronDown } from 'lucide-react';
import { readableError } from '../../../lib/errors';
import { Card, EmptyState, ListSkeleton, Pill } from '../shared';
import { RentReminders } from './RentReminders';
import { EmptyList, PaymentRows, PeriodRows, type RowContext } from './RentLists';
import RentSettings from './RentSettings';
import { Button, Field, Input, inputClass, Modal, money, Note } from './ui';
import { isDueSoon, periodState, prettyDate, reminderStatusLabel, tenantRentState } from './helpers';
import type { Landlord, Period, Tenant } from './types';

type Editor =
  | { kind: 'landlord'; record?: Landlord }
  | { kind: 'tenant'; record?: Tenant }
  | { kind: 'period'; tenant: Tenant; record?: Period }
  | { kind: 'payment'; record: Period }
  | { kind: 'archiveLandlord'; record: Landlord }
  | { kind: 'archiveTenant'; record: Tenant };

const tabs = ['Dashboard', 'Landlords', 'Tenants', 'Rent Payments', 'Reminders', 'Settings'] as const;
type Tab = (typeof tabs)[number];

class RentErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: string }> {
  state = { error: '' };
  static getDerivedStateFromError(error: unknown) {
    return { error: readableError(error) };
  }
  render() {
    return this.state.error ? (
      <div className="p-6 space-y-4">
        <Note error>Unable to load Rent Management: {this.state.error}</Note>
        <Button onClick={() => this.setState({ error: '' })}>Try again</Button>
      </div>
    ) : (
      this.props.children
    );
  }
}

export default function RentWorkspace() {
  return (
    <RentErrorBoundary>
      <WorkspaceContent />
    </RentErrorBoundary>
  );
}

function Kpi({ label, value, hint, accent = 'text-[#081730]' }: { label: string; value: number; hint: string; accent?: string }) {
  return (
    <Card className="p-4 sm:p-5">
      <p className="text-sm font-semibold text-slate-600">{label}</p>
      <p className={`mt-1.5 text-3xl font-extrabold ${accent}`}>{value}</p>
      <p className="mt-0.5 text-xs text-slate-500">{hint}</p>
    </Card>
  );
}

function WorkspaceContent() {
  const data = useQuery(api.rent.workspace, {});
  const saveLandlord = useMutation(api.rent.saveLandlord);
  const saveTenant = useMutation(api.rent.saveTenant);
  const savePeriod = useMutation(api.rent.savePeriod);
  const markPaid = useMutation(api.rent.markPaid);
  const archiveLandlord = useMutation(api.rent.archiveLandlord);
  const archiveTenant = useMutation(api.rent.archiveTenant);
  const retryReminder = useMutation(api.rent.retryReminder);
  const [tab, setTab] = useState<Tab>('Dashboard');
  const [search, setSearch] = useState('');
  const [landlordFilter, setLandlordFilter] = useState('');
  const [status, setStatus] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  // On phones the filters sit behind a button so the counts and lists stay near the top.
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function run(action: () => Promise<unknown>, message: string, close = false) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
      setNotice(message);
      if (close) setEditor(null);
    } catch (e) {
      setError(readableError(e));
    } finally {
      setBusy(false);
    }
  }
  function open(value: Editor) {
    setError('');
    setNotice('');
    setEditor(value);
  }
  function goTo(next: Tab) {
    setTab(next);
    setStatus('all');
    setError('');
  }

  if (!data) {
    return (
      <div className="p-4 sm:p-6">
        <ListSkeleton label="Loading rent records" />
      </div>
    );
  }

  const today = data.today;
  const tenantById = new Map<string, Tenant>(data.tenants.map((t) => [t._id, t]));
  const landlordById = new Map<string, Landlord>(data.landlords.map((l) => [l._id, l]));
  const periodById = new Map<string, Period>(data.periods.map((p) => [p._id, p]));
  const tenantActive = (t: Tenant) => !t.archived && !landlordById.get(t.landlordId)?.archived;
  const needle = search.trim().toLowerCase();
  const matchText = (...values: (string | undefined)[]) => !needle || values.join(' ').toLowerCase().includes(needle);
  const inDates = (date: string) => (!from || date >= from) && (!to || date <= to);
  const tenantMatches = (t: Tenant | undefined) =>
    Boolean(
      t &&
        (showArchived || tenantActive(t)) &&
        (!landlordFilter || t.landlordId === landlordFilter) &&
        matchText(t.name, t.property, t.email, t.whatsapp, landlordById.get(t.landlordId)?.name),
    );
  const tenantOfPeriod = (periodId: string) => {
    const period = periodById.get(periodId);
    return period ? tenantById.get(period.tenantId) : undefined;
  };

  // Everything the filters allow, before the status filter: the dashboard counts show the whole picture.
  const scoped = data.periods.filter((p) => tenantMatches(tenantById.get(p.tenantId)) && inDates(p.dueDate));
  const listed = scoped
    .filter((p) => status === 'all' || status === p.status || status === periodState(p, today))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const overdueList = listed.filter((p) => periodState(p, today) === 'overdue');
  const upcomingList = listed.filter((p) => periodState(p, today) === 'upcoming');
  const tenants = data.tenants.filter(tenantMatches);
  const landlords = data.landlords.filter(
    (l) =>
      (showArchived || !l.archived) &&
      (!landlordFilter || l._id === landlordFilter) &&
      (matchText(l.name, l.email, l.phone) || data.tenants.some((t) => t.landlordId === l._id && tenantMatches(t))),
  );
  const payments = data.payments
    .filter((p) => tenantMatches(tenantById.get(p.tenantId)) && inDates(p.paymentDate) && (status === 'all' || status === 'paid'))
    .sort((a, b) => b.paymentDate.localeCompare(a.paymentDate));
  const ctx: RowContext = {
    today, tenantById, landlordById, periodById,
    paymentByPeriod: new Map(data.payments.map((payment) => [payment.periodId as string, payment])),
    onEdit: (period, tenant) => open({ kind: 'period', tenant, record: period }),
    onPay: (period) => open({ kind: 'payment', record: period }),
  };

  const integrations = data.integrations;
  const undelivered = [!integrations.email.configured && 'email', !integrations.whatsapp.configured && 'WhatsApp'].filter(Boolean) as string[];
  const reminderStatuses = [...new Set(data.reminders.map((r) => r.status))];
  const showsDates = tab === 'Dashboard' || tab === 'Rent Payments' || tab === 'Reminders';
  const activeFilters = [needle, landlordFilter, showsDates && status !== 'all', showsDates && from, showsDates && to, showArchived].filter(Boolean).length;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-5">
      <section className="rounded-2xl bg-[#081730] p-5 sm:p-6 text-white">
        <p className="text-xs font-bold tracking-widest uppercase text-[#D6B265]">Staff only</p>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-xl sm:text-2xl font-extrabold">Rent Management</h2>
            <p className="mt-1 text-sm text-slate-300">Landlords, tenants, rent due dates, payments and reminders.</p>
          </div>
          <Pill tone="gold">Today · {prettyDate(today)} (Lagos)</Pill>
        </div>
      </section>

      <nav aria-label="Rent Management sections" className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {tabs.map((t) => (
          <Button key={t} secondary={tab !== t} aria-current={tab === t ? 'page' : undefined} className="px-2 text-xs sm:text-sm" onClick={() => goTo(t)}>
            {t}
          </Button>
        ))}
      </nav>

      {data.truncated && (
        <Note error>
          This workspace has reached a record limit, so counts and lists are partial. Archive old records or contact your administrator before relying on totals.
        </Note>
      )}
      {error && !editor && <Note error>{error}</Note>}
      {notice && <Note>{notice}</Note>}
      {(tab === 'Dashboard' || tab === 'Reminders') && (undelivered.length > 0 || !data.settings?.remindersEnabled) && (
        <div role="status" className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-bold">Reminders are not fully set up</p>
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {!data.settings?.remindersEnabled && <li>Automated reminders are switched off, so nothing is sent on a schedule.</li>}
            {undelivered.length > 0 && (
              <li>
                Delivery by {undelivered.join(' and ')} is not configured. Those reminders are logged as “not configured, not sent”; no message leaves the system.
              </li>
            )}
          </ul>
          <div className="mt-3"><Button secondary onClick={() => goTo('Settings')}>Open Settings</Button></div>
        </div>
      )}

      {tab !== 'Settings' && (
        <Card className="p-4">
          <button
            type="button"
            className="flex min-h-11 w-full items-center justify-between gap-3 text-left text-sm font-bold text-slate-900 md:hidden"
            aria-expanded={filtersOpen}
            aria-controls="rent-filters"
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <span>Search and filters{activeFilters ? ` · ${activeFilters} active` : ''}</span>
            <ChevronDown className={`size-5 shrink-0 transition-transform ${filtersOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
          <div id="rent-filters" className={`${filtersOpen ? 'mt-3 block' : 'hidden'} md:mt-0 md:block`}>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              <Input label="Search landlord, tenant or property" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, property, email…" />
              <Field label="Landlord">
                <select className={inputClass} value={landlordFilter} onChange={(e) => setLandlordFilter(e.target.value)}>
                  <option value="">All landlords</option>
                  {data.landlords.map((l) => (
                    <option key={l._id} value={l._id}>{l.name}{l.archived ? ' (archived)' : ''}</option>
                  ))}
                </select>
              </Field>
              {showsDates && (
                <>
                  <Field label={tab === 'Reminders' ? 'Payment or reminder status' : 'Payment status'}>
                    <select className={inputClass} value={status} onChange={(e) => setStatus(e.target.value)}>
                      <option value="all">All statuses</option>
                      {tab === 'Reminders'
                        ? reminderStatuses.map((s) => <option key={s} value={s}>{reminderStatusLabel(s)}</option>)
                        : (['upcoming', 'overdue', 'unpaid', 'paid'] as const).map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
                    </select>
                  </Field>
                  <Input label={tab === 'Reminders' ? 'Scheduled from' : 'Due or paid from'} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
                  <Input label="To" type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} />
                </>
              )}
              <div className="flex flex-wrap items-center gap-3 self-end xl:col-span-2">
                <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-700">
                  <input type="checkbox" className="size-5" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
                  Include archived
                </label>
                <Button
                  secondary
                  onClick={() => { setSearch(''); setLandlordFilter(''); setStatus('all'); setFrom(''); setTo(''); setShowArchived(false); }}
                >
                  Clear filters
                </Button>
              </div>
            </div>
          </div>
        </Card>
      )}

      {tab === 'Dashboard' && !data.landlords.length && !data.tenants.length && (
        <Card className="p-2">
          <EmptyState
            icon={Building2}
            title="No rent records yet"
            body="Add your first landlord and their tenants, or connect your Google Sheet to import the records you already keep."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button onClick={() => goTo('Landlords')}>Add a landlord</Button>
                <Button secondary onClick={() => goTo('Settings')}>Import from Google Sheets</Button>
              </div>
            }
          />
        </Card>
      )}

      {tab === 'Dashboard' && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-5">
            <Kpi label="Landlords" value={landlords.length} hint={showArchived ? 'Including archived' : 'Active'} />
            <Kpi label="Tenants" value={tenants.length} hint={showArchived ? 'Including archived' : 'Active tenancies'} />
            <Kpi label="Rent due soon" value={scoped.filter((p) => isDueSoon(p, today)).length} hint="Unpaid, due within 30 days" accent="text-amber-700" />
            <Kpi label="Overdue" value={scoped.filter((p) => periodState(p, today) === 'overdue').length} hint="Unpaid, past due date" accent="text-rose-700" />
            <div className="col-span-2 md:col-span-1">
              <Kpi label="Paid" value={scoped.filter((p) => p.status === 'paid').length} hint="Rental periods settled" accent="text-emerald-700" />
            </div>
          </div>
          <div className="grid items-start gap-5 xl:grid-cols-2">
            <Card className="p-5">
              <h3 className="font-extrabold">Overdue rent · {money(overdueList.reduce((sum, p) => sum + p.amount, 0))}</h3>
              <PeriodRows items={overdueList.slice(0, 5)} ctx={ctx} empty={activeFilters ? undefined : 'Nothing is overdue.'} />
              {overdueList.length > 5 && <Button secondary onClick={() => { setStatus('overdue'); setTab('Rent Payments'); }}>See all {overdueList.length} overdue</Button>}
            </Card>
            <Card className="p-5">
              <h3 className="font-extrabold">Upcoming rent</h3>
              <PeriodRows items={upcomingList.slice(0, 5)} ctx={ctx} empty={activeFilters ? undefined : 'No unpaid rent is coming up.'} />
              {upcomingList.length > 5 && <Button secondary onClick={() => { setStatus('upcoming'); setTab('Rent Payments'); }}>See all {upcomingList.length} upcoming</Button>}
            </Card>
          </div>
          <Card className="p-5">
            <h3 className="font-extrabold">Recent payments</h3>
            <PaymentRows items={payments.slice(0, 5)} ctx={ctx} />
          </Card>
        </>
      )}

      {tab === 'Landlords' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-extrabold">Landlords · {landlords.length}</h2>
            <Button onClick={() => open({ kind: 'landlord' })}>Add landlord</Button>
          </div>
          {landlords.length ? (
            landlords.map((l) => {
              const group = data.tenants.filter((t) => t.landlordId === l._id && (showArchived || !t.archived));
              return (
                <Card key={l._id} className="p-5">
                  <div className="flex flex-wrap justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-extrabold break-words">{l.name} {l.archived && <Pill tone="slate">Archived</Pill>}</h3>
                      <p className="text-sm text-slate-600 break-all">{l.email || 'No email'} · {l.phone || 'No phone'}</p>
                      <p className="text-xs text-slate-500 break-all">Landlord ID: {l._id}</p>
                      {l.notes && <p className="mt-2 text-sm whitespace-pre-wrap">{l.notes}</p>}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button secondary onClick={() => open({ kind: 'landlord', record: l })}>Edit</Button>
                      <Button secondary onClick={() => open({ kind: 'archiveLandlord', record: l })}>{l.archived ? 'Restore' : 'Archive'}</Button>
                    </div>
                  </div>
                  <div className="mt-4 border-t border-slate-100 pt-3">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-600">Tenants · {group.length}</p>
                    {group.length ? (
                      <ul className="divide-y divide-slate-100">
                        {group.map((t) => {
                          const rent = tenantRentState(data.periods.filter((p) => p.tenantId === t._id), today);
                          return (
                            <li key={t._id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5 text-sm">
                              <span className="min-w-0 flex-1 basis-48">
                                <span className="block font-semibold break-words">{t.name}{t.archived ? ' · Archived' : ''}</span>
                                <span className="block text-slate-600 break-words">{t.property}</span>
                              </span>
                              <Pill tone={rent.tone}>{rent.label}</Pill>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="py-3 text-sm text-slate-600">No tenants in this group yet.</p>
                    )}
                  </div>
                </Card>
              );
            })
          ) : (
            <Card className="p-5"><EmptyList>{data.landlords.length ? 'No landlords match these filters.' : 'No landlords yet. Add the first landlord, or import your sheet in Settings.'}</EmptyList></Card>
          )}
        </>
      )}

      {tab === 'Tenants' && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-extrabold">Tenants · {tenants.length}</h2>
            <Button disabled={!data.landlords.some((l) => !l.archived)} onClick={() => open({ kind: 'tenant' })}>Add tenant</Button>
          </div>
          {!data.landlords.some((l) => !l.archived) && <Note>Add an active landlord before creating a tenant.</Note>}
          {tenants.length ? (
            tenants.map((t) => {
              const own = data.periods.filter((p) => p.tenantId === t._id).sort((a, b) => b.dueDate.localeCompare(a.dueDate));
              return (
                <Card key={t._id} className="p-5">
                  <div className="flex flex-wrap justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-extrabold break-words">{t.name} {t.archived && <Pill tone="slate">Archived</Pill>}</h3>
                      <p className="text-sm text-slate-600 break-words">{t.property} · {landlordById.get(t.landlordId)?.name}</p>
                      <p className="text-sm text-slate-600">
                        Tenancy {t.startDate || t.endDate ? `${t.startDate ? prettyDate(t.startDate) : 'start not set'} to ${t.endDate ? prettyDate(t.endDate) : 'end not set'}` : 'dates not set'}
                      </p>
                      <p className="text-sm break-all">{t.email} · {t.whatsapp}</p>
                      <p className="text-xs text-slate-500 break-all">Tenant ID: {t._id}</p>
                      {t.notes && <p className="mt-2 text-sm whitespace-pre-wrap">{t.notes}</p>}
                    </div>
                    <div className="flex flex-wrap content-start gap-2">
                      <Button secondary onClick={() => open({ kind: 'tenant', record: t })}>Edit</Button>
                      <Button secondary onClick={() => open({ kind: 'archiveTenant', record: t })}>{t.archived ? 'Restore' : 'Archive'}</Button>
                      {tenantActive(t) && <Button onClick={() => open({ kind: 'period', tenant: t })}>Add next rental period</Button>}
                    </div>
                  </div>
                  <div className="mt-4 border-t border-slate-100">
                    <h4 className="pt-4 text-sm font-bold">Rental periods and payment history</h4>
                    {own.length ? <PeriodRows items={own} ctx={ctx} showTenant={false} /> : <EmptyList>No rental period yet. Add one so rent and reminders can be tracked.</EmptyList>}
                  </div>
                </Card>
              );
            })
          ) : (
            <Card className="p-5"><EmptyList>{data.tenants.length ? 'No tenants match these filters.' : 'No tenants yet. Add a landlord first, then add their tenants.'}</EmptyList></Card>
          )}
        </>
      )}

      {tab === 'Rent Payments' && (
        <>
          <Card className="p-5">
            <h2 className="font-extrabold">Rental periods</h2>
            <p className="mt-1 text-sm text-slate-600">
              Marking a period paid records the amount and date, and stops any reminders still waiting for it. A renewal is always a
              separate period, added from Tenants.
            </p>
            <PeriodRows items={listed} ctx={ctx} />
          </Card>
          <Card className="p-5">
            <h2 className="font-extrabold">Payment ledger</h2>
            <p className="mt-1 text-sm text-slate-600">Recorded payments are permanent and are never edited or deleted. The date filter applies to payment dates here.</p>
            <PaymentRows items={payments} ctx={ctx} />
          </Card>
        </>
      )}

      {tab === 'Reminders' && (
        <RentReminders
          data={data}
          tenantOf={tenantOfPeriod}
          tenantMatches={tenantMatches}
          inDates={inDates}
          status={status}
          busy={busy}
          onRetry={(id) => void run(() => retryReminder({ id }), 'Reminder queued for another attempt.')}
          onOpenSettings={() => goTo('Settings')}
        />
      )}

      {tab === 'Settings' && <RentSettings data={data} />}

      {editor && (
        <Modal
          title={
            editor.kind === 'landlord' ? `${editor.record ? 'Edit' : 'Add'} landlord`
              : editor.kind === 'tenant' ? `${editor.record ? 'Edit' : 'Add'} tenant`
              : editor.kind === 'period' ? `${editor.record ? 'Edit' : 'Add next'} rental period`
              : editor.kind === 'payment' ? 'Record payment and settle period'
              : `${editor.record.archived ? 'Restore' : 'Archive'} ${editor.record.name}`
          }
          busy={busy}
          onClose={() => { if (!busy) { setEditor(null); setError(''); } }}
        >
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const text = (key: string) => String(f.get(key) ?? '').trim();
              if (editor.kind === 'landlord') {
                void run(() => saveLandlord({ id: editor.record?._id, name: text('name'), email: text('email'), phone: text('phone'), notes: text('notes') }), 'Landlord saved.', true);
              } else if (editor.kind === 'tenant') {
                if (text('startDate') && text('endDate') && text('endDate') < text('startDate')) {
                  setError('The tenancy end date must be on or after the start date.');
                  return;
                }
                const first = editor.record ? {} : { firstDueDate: text('firstDueDate'), firstAmount: Number(text('firstAmount')) };
                void run(
                  () => saveTenant({
                    id: editor.record?._id, name: text('name'), email: text('email'), whatsapp: text('whatsapp'), property: text('property'),
                    landlordId: text('landlordId') as Id<'rentLandlords'>, startDate: text('startDate'), endDate: text('endDate'), notes: text('notes'), ...first,
                  }),
                  editor.record ? 'Tenant saved.' : 'Tenant added with their first rental period.',
                  true,
                );
              } else if (editor.kind === 'period') {
                void run(() => savePeriod({ id: editor.record?._id, tenantId: editor.tenant._id, dueDate: text('dueDate'), amount: Number(text('amount')) }), 'Rental period saved. Paid history is unchanged.', true);
              } else if (editor.kind === 'payment') {
                void run(() => markPaid({ periodId: editor.record._id, amount: Number(text('amount')), paymentDate: text('paymentDate') }), 'Payment recorded. The rental period is settled and its remaining reminders are stopped.', true);
              } else if (editor.kind === 'archiveLandlord') {
                void run(() => archiveLandlord({ id: editor.record._id, archived: !editor.record.archived }), editor.record.archived ? 'Landlord restored.' : 'Landlord archived.', true);
              } else {
                void run(() => archiveTenant({ id: editor.record._id, archived: !editor.record.archived }), editor.record.archived ? 'Tenant restored.' : 'Tenant archived.', true);
              }
            }}
          >
            {error && <Note error>{error}</Note>}
            <fieldset disabled={busy} className="space-y-4">
              {(editor.kind === 'landlord' || editor.kind === 'tenant') && (
                <>
                  <Input label="Full name" name="name" required defaultValue={editor.record?.name ?? ''} />
                  <Input label="Email" name="email" type="email" required={editor.kind === 'tenant'} defaultValue={editor.record?.email ?? ''} />
                  {editor.kind === 'landlord' ? (
                    <Input label="Phone (international format, optional)" name="phone" type="tel" placeholder="+2348033443794" defaultValue={editor.record?.phone ?? ''} />
                  ) : (
                    <>
                      <Input label="WhatsApp number (international format)" name="whatsapp" type="tel" required placeholder="+2348033443794" defaultValue={editor.record?.whatsapp ?? ''} />
                      <Input label="Property / address" name="property" required defaultValue={editor.record?.property ?? ''} />
                      <Field label="Landlord">
                        <select className={inputClass} name="landlordId" required defaultValue={editor.record?.landlordId ?? ''}>
                          <option value="" disabled>Select landlord</option>
                          {data.landlords
                            .filter((l) => !l.archived || l._id === editor.record?.landlordId)
                            .map((l) => <option key={l._id} value={l._id}>{l.name}{l.archived ? ' (archived)' : ''}</option>)}
                        </select>
                      </Field>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Input label="Tenancy start (optional)" name="startDate" type="date" defaultValue={editor.record?.startDate ?? ''} />
                        <Input label="Tenancy end (optional)" name="endDate" type="date" defaultValue={editor.record?.endDate ?? ''} />
                      </div>
                      {!editor.record && (
                        <div className="grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
                          <p className="text-sm text-slate-700 sm:col-span-2">The first rent to track. Reminders are scheduled from this due date.</p>
                          <Input label="Rent due date" name="firstDueDate" type="date" required />
                          <Input label="Rent amount (NGN)" name="firstAmount" type="number" min="0.01" step="0.01" required />
                        </div>
                      )}
                    </>
                  )}
                  <Field label="Notes">
                    <textarea className={inputClass} name="notes" rows={3} defaultValue={editor.record?.notes ?? ''} />
                  </Field>
                </>
              )}
              {editor.kind === 'period' && (
                <>
                  <Note>
                    {editor.tenant.name} · {editor.tenant.property}.{' '}
                    {editor.record ? 'Changing the due date moves the reminder schedule.' : 'Add a new due date for the next rent. This does not touch earlier or paid periods.'}
                  </Note>
                  <Input label="Rent due date" name="dueDate" type="date" required defaultValue={editor.record?.dueDate ?? ''} />
                  <Input label="Rent amount (NGN)" name="amount" type="number" min="0.01" step="0.01" required defaultValue={editor.record?.amount ?? ''} />
                </>
              )}
              {editor.kind === 'payment' && (
                <>
                  <Note>
                    Period due {prettyDate(editor.record.dueDate)} · Expected {money(editor.record.amount)}. This records a permanent payment
                    and marks the whole period paid.
                  </Note>
                  <Input label="Amount received (NGN)" name="amount" type="number" min="0.01" step="0.01" required defaultValue={editor.record.amount} />
                  <Input label="Payment date" name="paymentDate" type="date" required max={today} defaultValue={today} />
                  <label className="flex items-start gap-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
                    <input type="checkbox" required className="mt-1 size-4" />
                    <span>I confirm this amount settles the whole rental period, even if it differs from the expected rent. This is not a part-payment entry.</span>
                  </label>
                </>
              )}
              {(editor.kind === 'archiveLandlord' || editor.kind === 'archiveTenant') && (
                <p className="text-sm text-slate-700">
                  {editor.record.archived
                    ? 'Restore this record to active management?'
                    : 'Archive this record? It leaves active management and stops reminders; rental periods and payment history are kept. A landlord with active tenants cannot be archived.'}
                </p>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                <Button secondary onClick={() => { setEditor(null); setError(''); }}>Cancel</Button>
                <Button type="submit">
                  {busy ? 'Saving…' : editor.kind === 'payment' ? 'Confirm settlement' : editor.kind.startsWith('archive') ? 'Confirm' : 'Save'}
                </Button>
              </div>
            </fieldset>
          </form>
        </Modal>
      )}
    </div>
  );
}
