import React from 'react';
import { Pill, type Tone } from '../shared';
import { Button, money } from './ui';
import { dueLabel, periodState, prettyDate, type PeriodState } from './helpers';
import type { Landlord, Payment, Period, Tenant } from './types';

export type RowContext = {
  today: string;
  tenantById: Map<string, Tenant>;
  landlordById: Map<string, Landlord>;
  periodById: Map<string, Period>;
  /** The payment that settled a period, so a paid row can say when and how much. */
  paymentByPeriod: Map<string, Payment>;
  onEdit: (period: Period, tenant: Tenant) => void;
  onPay: (period: Period) => void;
};

const stateTone: Record<PeriodState, Tone> = { paid: 'green', overdue: 'rose', upcoming: 'gold' };

export function EmptyList({ children = 'No records match these filters.' }: { children?: React.ReactNode }) {
  return <p className="py-8 text-center text-sm text-slate-600">{children}</p>;
}

/**
 * Rental periods: who owes what, by when, with the actions that apply.
 * Inside a tenant's own card the tenant is already known, so `showTenant={false}` leaves the name and address out.
 */
export function PeriodRows({ items, ctx, showLandlord = true, showTenant = true, empty }: {
  items: Period[]; ctx: RowContext; showLandlord?: boolean; showTenant?: boolean; empty?: string;
}) {
  if (!items.length) return <EmptyList>{empty}</EmptyList>;
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((period) => {
        const tenant = ctx.tenantById.get(period.tenantId);
        const landlord = tenant && ctx.landlordById.get(tenant.landlordId);
        const state = periodState(period, ctx.today);
        const editable = period.status === 'unpaid' && tenant && !tenant.archived && !landlord?.archived;
        const payment = period.status === 'paid' ? ctx.paymentByPeriod.get(period._id) : undefined;
        return (
          <li key={period._id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 py-4">
            <div className="min-w-0 flex-1 basis-56">
              {showTenant && (
                <>
                  <p className="font-bold break-words">{tenant?.name ?? 'Unavailable tenant'}</p>
                  <p className="text-sm text-slate-600 break-words">{tenant?.property}</p>
                </>
              )}
              <p className={showTenant ? 'text-sm text-slate-600' : 'font-semibold text-slate-900'}>
                {showTenant && showLandlord && landlord ? <>{landlord.name} · </> : null}Due {prettyDate(period.dueDate)}
              </p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">{money(period.amount)}</p>
              {payment && <p className="text-sm text-emerald-800">Paid {prettyDate(payment.paymentDate)} · {money(payment.amount)} received</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone={stateTone[state]}>{dueLabel(period, ctx.today)}</Pill>
              {editable && tenant && (
                <>
                  <Button secondary onClick={() => ctx.onEdit(period, tenant)}>Edit period</Button>
                  <Button onClick={() => ctx.onPay(period)}>Mark paid</Button>
                </>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** The payment ledger. Payments are never edited or deleted. */
export function PaymentRows({ items, ctx }: { items: Payment[]; ctx: RowContext }) {
  if (!items.length) return <EmptyList>No payments recorded yet.</EmptyList>;
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((payment) => {
        const tenant = ctx.tenantById.get(payment.tenantId);
        const period = ctx.periodById.get(payment.periodId);
        return (
          <li key={payment._id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 py-4">
            <div className="min-w-0 flex-1 basis-56">
              <p className="font-bold break-words">{tenant?.name ?? 'Unavailable tenant'}</p>
              <p className="text-sm text-slate-600 break-words">{tenant?.property}</p>
              <p className="text-sm text-slate-600">Paid {prettyDate(payment.paymentDate)}</p>
              <p className="text-xs text-slate-500 break-all">
                For the period due {period ? prettyDate(period.dueDate) : 'unavailable'} · Reference {payment._id}
              </p>
            </div>
            <div className="text-right">
              <p className="font-bold text-slate-900">{money(payment.amount)}</p>
              {period && period.amount !== payment.amount && (
                <p className="text-xs text-amber-800">Expected {money(period.amount)}</p>
              )}
              <div className="mt-1"><Pill tone="green">Period settled</Pill></div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
