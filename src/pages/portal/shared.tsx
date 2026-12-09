import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Search, X } from 'lucide-react';
import type { FunctionReturnType } from 'convex/server';
import type { api } from '../../../convex/_generated/api';
import { readableError } from '../../lib/errors';

export type Me = NonNullable<FunctionReturnType<typeof api.roles.me>>;
export type Listing = FunctionReturnType<typeof api.listings.listForReview>[number];
export type Enquiry = FunctionReturnType<typeof api.enquiries.list>[number];
export type Account = FunctionReturnType<typeof api.roles.listUsers>[number];
export type ModerationStatus = Listing['moderationStatus'];
export type Availability = Listing['availability'];
export type EnquiryStatus = Enquiry['status'];

export type PortalView = 'overview' | 'properties' | 'enquiries' | 'add' | 'people' | 'settings' | 'rent';

export const availabilityOptions: Availability[] = ['Available', 'Under Offer', 'Sold', 'Rented', 'Leased'];

export type Tone = 'green' | 'amber' | 'blue' | 'rose' | 'slate' | 'dark' | 'gold' | 'violet';

const toneStyles: Record<Tone, { pill: string; dot: string }> = {
  green: {
    pill: 'bg-emerald-50 text-emerald-800 ring-1 ring-inset ring-emerald-600/25',
    dot: 'bg-emerald-600',
  },
  amber: {
    pill: 'bg-amber-50 text-amber-900 ring-1 ring-inset ring-amber-600/30',
    dot: 'bg-amber-600',
  },
  blue: {
    pill: 'bg-[#EFF6FF] text-[#17358F] ring-1 ring-inset ring-[#1E40AF]/25',
    dot: 'bg-[#1E40AF]',
  },
  rose: {
    pill: 'bg-rose-50 text-rose-800 ring-1 ring-inset ring-rose-600/25',
    dot: 'bg-rose-600',
  },
  gold: {
    pill: 'bg-[#FEF9EC] text-[#78530D] ring-1 ring-inset ring-[#D6B265]/55',
    dot: 'bg-[#B4821E]',
  },
  slate: {
    pill: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-300/80',
    dot: 'bg-slate-500',
  },
  dark: {
    pill: 'bg-[#0B1F3A] text-white ring-1 ring-inset ring-[#0B1F3A]',
    dot: 'bg-[#D6B265]',
  },
  violet: {
    pill: 'bg-[#FEF9EC] text-[#78530D] ring-1 ring-inset ring-[#D6B265]/55',
    dot: 'bg-[#B4821E]',
  },
};

export function Pill({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  const style = toneStyles[tone];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold leading-none ${style.pill}`}>
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dot}`} aria-hidden="true" />
      {children}
    </span>
  );
}

// The one status a property card shows: moderation first, then availability.
export function listingStatus(item: Pick<Listing, 'moderationStatus' | 'availability'>): { label: string; tone: Tone } {
  if (item.moderationStatus === 'pending_review') return { label: 'Awaiting review', tone: 'amber' };
  if (item.moderationStatus === 'changes_requested') return { label: 'Changes requested', tone: 'gold' };
  if (item.moderationStatus === 'rejected') return { label: 'Rejected', tone: 'rose' };
  if (item.availability === 'Available') return { label: 'Available', tone: 'green' };
  if (item.availability === 'Under Offer') return { label: 'Under offer', tone: 'blue' };
  return { label: item.availability, tone: 'dark' };
}

export const enquiryStatusMeta: Record<EnquiryStatus, { label: string; tone: Tone }> = {
  new: { label: 'New', tone: 'rose' },
  contacted: { label: 'Contacted', tone: 'blue' },
  inspection_scheduled: { label: 'Inspection booked', tone: 'gold' },
  closed: { label: 'Closed', tone: 'slate' },
};

export function initials(name?: string | null) {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

const avatarColors = ['bg-[#1E40AF]', 'bg-[#0B1F3A]', 'bg-[#0F766E]', 'bg-[#9A6B16]', 'bg-[#17358F]', 'bg-[#334155]'];

export function Avatar({ name, image, size = 40 }: { name?: string | null; image?: string | null; size?: number }) {
  const color = avatarColors[(name ?? '').split('').reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % avatarColors.length];
  const style = { width: size, height: size, fontSize: Math.round(size * 0.37) };
  if (image) {
    return (
      <img
        src={image}
        alt=""
        style={style}
        className="rounded-full object-cover shrink-0 ring-2 ring-white shadow-xs"
        referrerPolicy="no-referrer"
      />
    );
  }
  return (
    <span
      style={style}
      className={`${color} rounded-full shrink-0 grid place-items-center font-extrabold tracking-tight text-white ring-2 ring-white shadow-xs`}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}

export function Card({ className = '', children }: { className?: string; children: React.ReactNode }) {
  return (
    <section
      className={`rounded-2xl border border-slate-200/90 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-16px_rgba(15,23,42,0.10)] ${className}`}
    >
      {children}
    </section>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-12 sm:py-16 px-6 text-center max-w-sm mx-auto">
      <span className="mx-auto grid place-items-center w-12 h-12 rounded-2xl bg-[#EFF6FF] ring-1 ring-[#1E40AF]/15">
        <Icon className="w-5 h-5 text-[#1E40AF]" />
      </span>
      <p className="mt-4 text-base font-extrabold text-slate-900">{title}</p>
      <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{body}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function ListSkeleton({ label, rows = 4 }: { label: string; rows?: number }) {
  return (
    <div className="p-3 space-y-2.5" role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="flex items-center gap-3 rounded-2xl border border-slate-200/70 bg-white p-3.5 animate-pulse">
          <div className="w-12 h-12 rounded-xl bg-slate-200 shrink-0" />
          <div className="flex-1 space-y-2 min-w-0">
            <div className="h-3.5 w-3/4 rounded bg-slate-200" />
            <div className="h-3 w-1/2 rounded bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}

export const inputClass =
  'w-full h-11 rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#1E40AF] focus:outline-none focus:ring-3 focus:ring-[#1E40AF]/15';
export const labelClass = 'text-xs font-bold uppercase tracking-wider text-slate-600';

export function timeAgo(ms: number) {
  const minutes = Math.round((Date.now() - ms) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} d ago`;
  return formatDate(ms);
}

export function formatDate(ms: number) {
  return new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

// Wide screens show the list and the detail side by side.
export function isWideScreen() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(min-width: 1024px)').matches;
}

export function useWideScreen() {
  const [wide, setWide] = useState(isWideScreen);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia('(min-width: 1024px)');
    setWide(mql.matches);
    const onChange = (event: MediaQueryListEvent) => setWide(event.matches);
    mql.addEventListener?.('change', onChange);
    return () => mql.removeEventListener?.('change', onChange);
  }, []);
  return wide;
}

export function whatsappLink(phone: string) {
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('0')) digits = `234${digits.slice(1)}`;
  return `https://wa.me/${digits}`;
}

// Runs one action at a time and keeps its result message.
export function useRunner() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const run = useCallback(async (action: () => Promise<string | void>) => {
    setBusy(true);
    setMessage(null);
    try {
      const text = await action();
      if (text) setMessage({ text, error: false });
      return true;
    } catch (error) {
      setMessage({ text: readableError(error), error: true });
      return false;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, message, setMessage, run };
}

export function Notice({ message }: { message: { text: string; error: boolean } | null }) {
  if (!message) return null;
  const Icon = message.error ? AlertCircle : CheckCircle2;
  return (
    <div
      role="status"
      className={`flex items-start gap-3 rounded-xl px-4 py-3 text-sm font-medium ${
        message.error
          ? 'bg-rose-50 text-rose-900 border border-rose-200'
          : 'bg-emerald-50 text-emerald-900 border border-emerald-200'
      }`}
    >
      <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${message.error ? 'text-rose-600' : 'text-emerald-600'}`} aria-hidden="true" />
      <span>{message.text}</span>
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return (
    <div className="relative">
      <label className="block">
        <span className="sr-only">{placeholder}</span>
        <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" aria-hidden="true" />
        <input
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          className={`w-full h-11 rounded-xl border border-slate-300 bg-white pl-10 ${value ? 'pr-10' : 'pr-3.5'} text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#1E40AF] focus:outline-none focus:ring-3 focus:ring-[#1E40AF]/15`}
        />
      </label>
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 grid place-items-center w-8 h-8 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
