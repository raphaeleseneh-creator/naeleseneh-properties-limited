import React, { useCallback, useState } from 'react';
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

export type PortalView = 'overview' | 'properties' | 'enquiries' | 'add' | 'people' | 'settings';

export const availabilityOptions: Availability[] = ['Available', 'Under Offer', 'Sold', 'Rented', 'Leased'];

type Tone = 'green' | 'amber' | 'blue' | 'rose' | 'slate' | 'dark' | 'violet';

const toneClasses: Record<Tone, string> = {
  green: 'bg-emerald-500 text-white',
  amber: 'bg-amber-500 text-white',
  blue: 'bg-[#1E40AF] text-white',
  rose: 'bg-rose-500 text-white',
  slate: 'bg-slate-200 text-slate-700',
  dark: 'bg-[#0B1F3A] text-white',
  violet: 'bg-[#5B4BD6] text-white',
};

export function Pill({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold ${toneClasses[tone]}`}>
      {children}
    </span>
  );
}

// The one status a property card shows: moderation first, then availability.
export function listingStatus(item: Pick<Listing, 'moderationStatus' | 'availability'>): { label: string; tone: Tone } {
  if (item.moderationStatus === 'pending_review') return { label: 'Awaiting review', tone: 'amber' };
  if (item.moderationStatus === 'changes_requested') return { label: 'Changes requested', tone: 'violet' };
  if (item.moderationStatus === 'rejected') return { label: 'Rejected', tone: 'rose' };
  if (item.availability === 'Available') return { label: 'Available', tone: 'green' };
  if (item.availability === 'Under Offer') return { label: 'Under offer', tone: 'blue' };
  return { label: item.availability, tone: 'dark' };
}

export const enquiryStatusMeta: Record<EnquiryStatus, { label: string; tone: Tone }> = {
  new: { label: 'New', tone: 'rose' },
  contacted: { label: 'Contacted', tone: 'blue' },
  inspection_scheduled: { label: 'Inspection booked', tone: 'violet' },
  closed: { label: 'Closed', tone: 'slate' },
};

export function initials(name?: string | null) {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

const avatarColors = ['bg-[#1E40AF]', 'bg-[#0F766E]', 'bg-[#B45309]', 'bg-[#5B4BD6]', 'bg-[#BE185D]', 'bg-[#0B1F3A]'];

export function Avatar({ name, image, size = 40 }: { name?: string | null; image?: string | null; size?: number }) {
  const color = avatarColors[(name ?? '').split('').reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % avatarColors.length];
  const style = { width: size, height: size, fontSize: Math.round(size * 0.38) };
  if (image) return <img src={image} alt="" style={style} className="rounded-full object-cover shrink-0" referrerPolicy="no-referrer" />;
  return (
    <span style={style} className={`${color} rounded-full shrink-0 grid place-items-center font-bold text-white`} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

export function Card({ className = '', children }: { className?: string; children: React.ReactNode }) {
  return <section className={`rounded-2xl border border-[#E6E8F2] bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] ${className}`}>{children}</section>;
}

export function EmptyState({ icon: Icon, title, body }: { icon: React.ComponentType<{ className?: string }>; title: string; body: string }) {
  return (
    <div className="py-16 px-6 text-center">
      <span className="mx-auto grid place-items-center w-12 h-12 rounded-2xl bg-[#E8EDFB]">
        <Icon className="w-5 h-5 text-[#1E40AF]" />
      </span>
      <p className="mt-4 font-bold text-slate-800">{title}</p>
      <p className="mt-1 text-sm text-slate-500">{body}</p>
    </div>
  );
}

export const inputClass =
  'w-full h-11 rounded-xl border border-[#DCDFEA] bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15';
export const labelClass = 'text-xs font-semibold text-slate-500';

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
  return (
    <p role="status" className={`rounded-xl px-4 py-3 text-sm ${message.error ? 'bg-rose-50 text-rose-800 border border-rose-200' : 'bg-emerald-50 text-emerald-800 border border-emerald-200'}`}>
      {message.text}
    </p>
  );
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return (
    <label className="relative block">
      <span className="sr-only">{placeholder}</span>
      <svg viewBox="0 0 24 24" className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="w-full h-11 rounded-xl border border-[#DCDFEA] bg-white pl-10 pr-3 text-sm placeholder:text-slate-400 focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
      />
    </label>
  );
}
