import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CalendarClock,
  ChevronLeft,
  Inbox,
  Mail,
  MessageCircle,
  Phone,
  Trash2,
  X,
} from 'lucide-react';
import { useMutation } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import {
  Avatar,
  Card,
  EmptyState,
  Notice,
  Pill,
  SearchBox,
  enquiryStatusMeta,
  formatDate,
  inputClass,
  isWideScreen,
  timeAgo,
  useRunner,
  whatsappLink,
  type Enquiry,
  type EnquiryStatus,
  type Listing,
} from './shared';

const statusOrder: EnquiryStatus[] = ['new', 'contacted', 'inspection_scheduled', 'closed'];
type Filter = 'open' | 'all' | EnquiryStatus;

export function EnquiriesView({
  enquiries,
  listings,
  selectedId,
  onSelect,
  propertyRef,
  onClearPropertyRef,
  onOpenProperty,
}: {
  enquiries: Enquiry[] | undefined;
  listings: Listing[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  propertyRef: string | null;
  onClearPropertyRef: () => void;
  onOpenProperty: (listingId: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>(propertyRef ? 'all' : 'open');
  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (enquiries ?? []).filter((item) =>
      (filter === 'all' || (filter === 'open' ? item.status !== 'closed' : item.status === filter)) &&
      (!propertyRef || item.propertyRef === propertyRef) &&
      (!term || `${item.name} ${item.email} ${item.phone} ${item.reference} ${item.propertyRef ?? ''} ${item.propertyTitle ?? ''} ${item.message}`.toLowerCase().includes(term)));
  }, [enquiries, search, filter, propertyRef]);
  const selected = (enquiries ?? []).find((item) => item._id === selectedId) ?? null;

  useEffect(() => {
    if (!selectedId && shown.length > 0 && isWideScreen()) onSelect(shown[0]._id);
  }, [selectedId, shown, onSelect]);

  const counts = useMemo(() => {
    const result: Record<string, number> = { open: 0, all: enquiries?.length ?? 0 };
    for (const item of enquiries ?? []) {
      result[item.status] = (result[item.status] ?? 0) + 1;
      if (item.status !== 'closed') result.open += 1;
    }
    return result;
  }, [enquiries]);

  return (
    <div className="lg:grid lg:grid-cols-[360px_minmax(0,1fr)] lg:h-full">
      <aside className={`${selected ? 'hidden lg:flex' : 'flex'} flex-col lg:min-h-0 bg-[#F7F8FC] lg:border-r border-[#E6E8F2]`}>
        <div className="p-4 sm:p-5 space-y-3 border-b border-[#E6E8F2]">
          <h2 className="text-lg font-extrabold text-slate-950">Enquiries</h2>
          <SearchBox value={search} onChange={setSearch} placeholder="Search name, phone, property" />
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-semibold text-slate-500">{shown.length} shown</p>
            <select aria-label="Filter enquiries" value={filter} onChange={(event) => setFilter(event.target.value as Filter)} className="h-8 rounded-lg bg-transparent text-xs font-bold text-slate-800 focus:outline-none">
              <option value="open">Open ({counts.open})</option>
              {statusOrder.map((status) => <option key={status} value={status}>{enquiryStatusMeta[status].label} ({counts[status] ?? 0})</option>)}
              <option value="all">All enquiries ({counts.all})</option>
            </select>
          </div>
          {propertyRef && (
            <p className="flex items-center justify-between gap-2 rounded-xl bg-[#E8EDFB] px-3 py-2 text-xs font-semibold text-[#17358F]">
              Property {propertyRef}
              <button onClick={onClearPropertyRef} aria-label="Show enquiries for every property" className="grid place-items-center w-5 h-5 rounded-full hover:bg-white/70"><X className="w-3.5 h-3.5" /></button>
            </p>
          )}
        </div>
        <div className="lg:flex-1 lg:overflow-y-auto p-3 space-y-2">
          {enquiries === undefined ? (
            <p className="p-6 text-sm text-slate-500">Loading enquiries…</p>
          ) : shown.length === 0 ? (
            <EmptyState icon={Inbox} title={enquiries.length ? 'Nothing matches' : 'No enquiries yet'} body={enquiries.length ? 'Try another search or filter.' : 'Messages sent from the website appear here.'} />
          ) : shown.map((item) => {
            const active = item._id === selectedId;
            const meta = enquiryStatusMeta[item.status];
            return (
              <button
                key={item._id}
                type="button"
                onClick={() => onSelect(item._id)}
                aria-current={active ? 'true' : undefined}
                className={`w-full text-left rounded-2xl p-3.5 transition-colors ${active ? 'bg-white shadow-[0_4px_16px_rgba(15,23,42,0.08)] ring-1 ring-[#E6E8F2]' : 'hover:bg-white/70'}`}
              >
                <span className="flex items-start gap-3">
                  <Avatar name={item.name} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className={`text-sm truncate ${item.status === 'new' ? 'font-extrabold text-slate-950' : 'font-semibold text-slate-800'}`}>{item.name}</span>
                      <span className="text-[11px] text-slate-400 shrink-0">{timeAgo(item._creationTime)}</span>
                    </span>
                    <span className="block text-xs text-slate-500 truncate">{item.type}{item.propertyRef ? ` · ${item.propertyRef}` : ''}</span>
                    <span className="mt-1.5 flex items-end justify-between gap-2">
                      <span className="text-xs text-slate-600 line-clamp-1">{item.message}</span>
                      <Pill tone={meta.tone}>{meta.label}</Pill>
                    </span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </aside>

      <div className={`${selected ? 'block' : 'hidden lg:block'} lg:min-h-0 lg:overflow-y-auto`}>
        {selected ? (
          <EnquiryDetail
            key={selected._id}
            enquiry={selected}
            listing={selected.propertyRef ? listings.find((item) => item.referenceCode === selected.propertyRef) : undefined}
            onBack={() => onSelect(null)}
            onDeleted={() => onSelect(null)}
            onOpenProperty={onOpenProperty}
          />
        ) : (
          <div className="h-full grid place-items-center p-10">
            <EmptyState icon={Inbox} title="Select an enquiry" body="Choose an enquiry to read it and follow up." />
          </div>
        )}
      </div>
    </div>
  );
}

function EnquiryDetail({
  enquiry,
  listing,
  onBack,
  onDeleted,
  onOpenProperty,
}: {
  enquiry: Enquiry;
  listing?: Listing;
  onBack: () => void;
  onDeleted: () => void;
  onOpenProperty: (listingId: string) => void;
}) {
  const update = useMutation(api.enquiries.update);
  const remove = useMutation(api.enquiries.remove);
  const { busy, message, run } = useRunner();
  const [notes, setNotes] = useState(enquiry.staffNotes ?? '');
  const meta = enquiryStatusMeta[enquiry.status];
  const subject = `Re: your ${enquiry.type.toLowerCase()}${enquiry.propertyRef ? ` (${enquiry.propertyRef})` : ''}`;
  const firstName = enquiry.name.split(' ')[0];

  const setStatus = (status: EnquiryStatus) =>
    run(async () => { await update({ id: enquiry._id, status }); return `Marked as ${enquiryStatusMeta[status].label.toLowerCase()}.`; });

  return (
    <div className="p-4 sm:p-6 xl:p-8 space-y-5">
      <button onClick={onBack} className="lg:hidden inline-flex items-center gap-1 text-sm font-bold text-slate-600"><ChevronLeft className="w-4 h-4" />All enquiries</button>
      <Notice message={message} />

      <div className="grid xl:grid-cols-[minmax(0,1fr)_300px] gap-5 items-start">
        <div className="space-y-5 min-w-0">
          <Card className="p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone={meta.tone}>{meta.label}</Pill>
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">{enquiry.type}</span>
              <span className="text-xs text-slate-400">· {enquiry.reference}</span>
            </div>
            <h1 className="mt-3 text-xl sm:text-2xl font-extrabold text-slate-950">{enquiry.name}</h1>
            <p className="mt-1 text-sm text-slate-500">Received {formatDate(enquiry._creationTime)} at {new Date(enquiry._creationTime).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}{enquiry.sourcePage ? ` from the ${enquiry.sourcePage} page` : ''}</p>

            {enquiry.preferredWindow && (
              <p className="mt-5 flex items-center gap-2 rounded-xl bg-[#F1EEFF] px-4 py-3 text-sm font-semibold text-[#4B3BC4]"><CalendarClock className="w-4 h-4" />Preferred inspection time: {enquiry.preferredWindow}</p>
            )}
            <h2 className="mt-5 text-sm font-extrabold text-slate-900">Message</h2>
            <p className="mt-2 text-sm text-slate-700 leading-relaxed whitespace-pre-line">{enquiry.message}</p>
          </Card>

          {(listing || enquiry.propertyRef) && (
            <Card className="p-4 flex items-center gap-4">
              <span className="w-20 h-16 shrink-0 rounded-xl overflow-hidden bg-slate-100 grid place-items-center">
                {listing?.photoUrls[0] ? <img src={listing.photoUrls[0]} alt="" className="w-full h-full object-cover" /> : <Building2 className="w-5 h-5 text-slate-400" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-slate-400">{enquiry.propertyRef}</p>
                <p className="text-sm font-bold text-slate-900 truncate">{listing?.title ?? enquiry.propertyTitle ?? 'Property'}</p>
                {listing && <p className="text-xs text-slate-500 truncate">Listed by {[listing.attributionName, listing.attributionCompany].filter(Boolean).join(', ') || 'the office'}{listing.attributionPhone ? ` · ${listing.attributionPhone}` : ''}</p>}
                {!listing && <p className="text-xs text-slate-500">This property is no longer in the system.</p>}
              </div>
              {listing && <button onClick={() => onOpenProperty(listing._id)} className="h-9 px-3 rounded-lg border border-[#DCDFEA] text-xs font-bold text-slate-700 hover:border-[#1E40AF] shrink-0">Open property</button>}
            </Card>
          )}

          <Card className="p-5 sm:p-6">
            <h2 className="text-sm font-extrabold text-slate-900">Follow-up</h2>
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Enquiry status">
              {statusOrder.map((status) => (
                <button key={status} disabled={busy || enquiry.status === status} onClick={() => setStatus(status)} aria-pressed={enquiry.status === status} className={`h-9 px-3.5 rounded-full text-xs font-bold border transition-colors ${enquiry.status === status ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]' : 'bg-white text-slate-700 border-[#DCDFEA] hover:border-[#1E40AF]'}`}>
                  {enquiryStatusMeta[status].label}
                </button>
              ))}
            </div>
            <label className="block mt-5">
              <span className="text-xs font-semibold text-slate-500">Office notes (only staff see these)</span>
              <textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={4} placeholder="e.g. Called on Monday, inspection set for Saturday 10am. Realtor informed." className={`mt-1.5 ${inputClass} h-auto py-3`} />
            </label>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-400">{enquiry.handledBy ? `Last updated by ${enquiry.handledBy}, ${timeAgo(enquiry.updatedAt)}` : 'Not handled yet'}</p>
              <button disabled={busy || notes === (enquiry.staffNotes ?? '')} onClick={() => run(async () => { await update({ id: enquiry._id, staffNotes: notes }); return 'Notes saved.'; })} className="h-9 px-4 rounded-lg bg-[#1E40AF] text-white text-xs font-bold disabled:opacity-40">Save notes</button>
            </div>
          </Card>
        </div>

        <div className="space-y-5">
          <section className="rounded-2xl bg-[#0B1F3A] text-white p-5">
            <div className="flex items-center gap-3">
              <Avatar name={enquiry.name} size={44} />
              <div className="min-w-0">
                <p className="font-bold truncate">{enquiry.name}</p>
                <p className="text-xs text-slate-300">{enquiry.type}</p>
              </div>
            </div>
            <dl className="mt-5 space-y-2.5 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-slate-400">Phone</dt><dd className="font-semibold text-right break-all">{enquiry.phone}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-slate-400">Email</dt><dd className="font-semibold text-right break-all">{enquiry.email}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-slate-400">Received</dt><dd className="font-semibold">{formatDate(enquiry._creationTime)}</dd></div>
            </dl>
            <div className="mt-5 grid gap-2">
              <a href={`tel:${enquiry.phone.replace(/\s/g, '')}`} className="flex items-center justify-center gap-2 h-11 rounded-xl bg-[#3B5BDB] text-sm font-bold hover:bg-[#3451C7]"><Phone className="w-4 h-4" />Call {firstName}</a>
              <div className="grid grid-cols-2 gap-2">
                <a href={whatsappLink(enquiry.phone)} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-1.5 h-10 rounded-xl bg-white/10 text-xs font-bold hover:bg-white/15"><MessageCircle className="w-4 h-4" />WhatsApp</a>
                <a href={`mailto:${enquiry.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`Dear ${firstName},\n\n`)}`} className="flex items-center justify-center gap-1.5 h-10 rounded-xl bg-white/10 text-xs font-bold hover:bg-white/15"><Mail className="w-4 h-4" />Email</a>
              </div>
            </div>
          </section>
          <Card>
            <button disabled={busy} onClick={() => { if (window.confirm('Delete this enquiry permanently?')) run(async () => { await remove({ id: enquiry._id }); onDeleted(); }); }} className="w-full flex items-center gap-3 p-4 text-left text-rose-700 hover:bg-rose-50 rounded-2xl disabled:opacity-50">
              <span className="grid place-items-center w-9 h-9 rounded-xl bg-rose-50"><Trash2 className="w-4 h-4" /></span>
              <span className="text-sm font-bold">Delete enquiry</span>
            </button>
          </Card>
        </div>
      </div>
    </div>
  );
}
