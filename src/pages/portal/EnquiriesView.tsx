import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CalendarClock,
  Check,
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
  ListSkeleton,
  Notice,
  Pill,
  SearchBox,
  enquiryStatusMeta,
  formatDate,
  inputClass,
  timeAgo,
  useRunner,
  useWideScreen,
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
    return (enquiries ?? []).filter(
      (item) =>
        (filter === 'all' || (filter === 'open' ? item.status !== 'closed' : item.status === filter)) &&
        (!propertyRef || item.propertyRef === propertyRef) &&
        (!term ||
          `${item.name} ${item.email} ${item.phone} ${item.reference} ${item.propertyRef ?? ''} ${item.propertyTitle ?? ''} ${item.message}`
            .toLowerCase()
            .includes(term)),
    );
  }, [enquiries, search, filter, propertyRef]);

  const wide = useWideScreen();
  const selected =
    (enquiries ?? []).find((item) => item._id === selectedId) ?? (wide ? shown[0] ?? null : null);

  useEffect(() => {
    if (!selectedId && shown.length > 0 && wide) onSelect(shown[0]._id);
  }, [selectedId, shown, wide, onSelect]);

  const counts = useMemo(() => {
    const result: Record<string, number> = { open: 0, all: enquiries?.length ?? 0 };
    for (const item of enquiries ?? []) {
      result[item.status] = (result[item.status] ?? 0) + 1;
      if (item.status !== 'closed') result.open += 1;
    }
    return result;
  }, [enquiries]);

  const quickTabs: Array<{ id: Filter; label: string; count: number }> = [
    { id: 'open', label: 'Open', count: counts.open },
    { id: 'new', label: 'New', count: counts.new ?? 0 },
    { id: 'inspection_scheduled', label: 'Booked', count: counts.inspection_scheduled ?? 0 },
    { id: 'all', label: 'All', count: counts.all },
  ];

  return (
    <div className="lg:grid lg:grid-cols-[350px_minmax(0,1fr)] xl:grid-cols-[390px_minmax(0,1fr)] lg:h-full">
      {/* Master Inbox List */}
      <aside className={`${selected ? 'hidden lg:flex' : 'flex'} flex-col lg:min-h-0 bg-slate-50/80 lg:border-r border-slate-200`}>
        <div className="p-4 sm:p-5 space-y-3 border-b border-slate-200 bg-white">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-extrabold text-slate-950">Enquiries</h2>
              <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700 tabular-nums">
                {shown.length}
              </span>
            </div>
            <select
              aria-label="Filter enquiries"
              value={filter}
              onChange={(event) => setFilter(event.target.value as Filter)}
              className="h-8 max-w-[150px] rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-bold text-slate-700 focus:border-[#1E40AF] focus:outline-none cursor-pointer"
            >
              <option value="open">Open ({counts.open})</option>
              {statusOrder.map((status) => (
                <option key={status} value={status}>
                  {enquiryStatusMeta[status].label} ({counts[status] ?? 0})
                </option>
              ))}
              <option value="all">All enquiries ({counts.all})</option>
            </select>
          </div>

          <SearchBox value={search} onChange={setSearch} placeholder="Search name, phone, ref or message" />

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
            {quickTabs.map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`h-8 px-3 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    active ? 'bg-[#0B1F3A] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
                  }`}
                >
                  {tab.label} ({tab.count})
                </button>
              );
            })}
          </div>

          {propertyRef && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[#1E40AF]/20 bg-[#EFF6FF] px-3 py-2 text-xs font-bold text-[#17358F]">
              <span>
                Filtered by property <span className="font-mono">{propertyRef}</span>
              </span>
              <button
                type="button"
                onClick={onClearPropertyRef}
                aria-label="Show enquiries for every property"
                className="grid place-items-center w-7 h-7 rounded-lg hover:bg-white/80 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        <div className="lg:flex-1 lg:overflow-y-auto">
          {enquiries === undefined ? (
            <ListSkeleton label="Loading enquiries…" />
          ) : shown.length === 0 ? (
            <EmptyState
              icon={Inbox}
              title={enquiries.length ? 'Nothing matches' : 'No enquiries yet'}
              body={
                enquiries.length
                  ? 'Try another search term or switch to All enquiries.'
                  : 'Messages and inspection bookings sent from the website appear here.'
              }
              action={
                enquiries.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setFilter('all');
                      if (propertyRef) onClearPropertyRef();
                    }}
                    className="inline-flex items-center min-h-9 px-3.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:border-[#1E40AF] cursor-pointer"
                  >
                    Show all enquiries
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-2.5 p-3 sm:p-4 lg:p-3">
              {shown.map((item) => {
                const active = item._id === selected?._id;
                const meta = enquiryStatusMeta[item.status];
                const isNew = item.status === 'new';
                return (
                  <button
                    key={item._id}
                    type="button"
                    onClick={() => onSelect(item._id)}
                    aria-current={active ? 'true' : undefined}
                    className={`w-full text-left rounded-2xl border p-3.5 transition-all cursor-pointer ${
                      active
                        ? 'bg-white border-[#1E40AF] shadow-[0_6px_20px_-10px_rgba(30,64,175,0.28)] ring-1 ring-[#1E40AF]/20'
                        : 'bg-white border-slate-200/80 hover:border-slate-300 hover:shadow-xs'
                    }`}
                  >
                    <span className="flex items-start gap-3">
                      <span className="relative mt-0.5 shrink-0">
                        <Avatar name={item.name} size={38} />
                        {isNew && (
                          <span
                            className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-rose-600 ring-2 ring-white"
                            aria-hidden="true"
                          />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className={`text-sm truncate ${isNew ? 'font-extrabold text-slate-950' : 'font-bold text-slate-800'}`}>
                            {item.name}
                          </span>
                          <span className="text-xs text-slate-500 shrink-0 tabular-nums">{timeAgo(item._creationTime)}</span>
                        </span>
                        <span className="mt-0.5 block text-xs text-slate-500 truncate">
                          {item.type}
                          {item.propertyRef && (
                            <>
                              {' · '}
                              <span className="font-mono font-semibold text-slate-700">{item.propertyRef}</span>
                            </>
                          )}
                        </span>
                        <span className="mt-2 flex items-center justify-between gap-2">
                          <span className="text-xs text-slate-600 line-clamp-1">{item.message}</span>
                          <Pill tone={meta.tone}>{meta.label}</Pill>
                        </span>
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </aside>

      {/* Detail Pane */}
      <div className={`${selected ? 'block' : 'hidden lg:block'} lg:min-h-0 lg:overflow-y-auto bg-slate-50`}>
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
            <EmptyState icon={Inbox} title="Select an enquiry" body="Choose an enquiry from the inbox to read the message, contact the client and record office notes." />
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
  const firstName = enquiry.name.trim().split(/\s+/)[0] || 'client';

  const setStatus = (status: EnquiryStatus) =>
    run(async () => {
      await update({ id: enquiry._id, status });
      return `Marked as ${enquiryStatusMeta[status].label.toLowerCase()}.`;
    });

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-5 max-w-6xl mx-auto">
      <button
        type="button"
        onClick={onBack}
        className="lg:hidden inline-flex items-center gap-1.5 min-h-11 px-3 -ml-3 rounded-xl text-sm font-bold text-slate-700 hover:bg-slate-200/60 cursor-pointer"
      >
        <ChevronLeft className="w-4 h-4" />
        All enquiries
      </button>

      <Notice message={message} />

      <div className="grid 2xl:grid-cols-[minmax(0,1fr)_320px] gap-5 items-start">
        <div className="space-y-5 min-w-0">
          {/* Enquiry Header & Message */}
          <Card className="p-5 sm:p-6">
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone={meta.tone}>{meta.label}</Pill>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">{enquiry.type}</span>
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                {enquiry.reference}
              </span>
            </div>

            <h2 className="mt-3 text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950">{enquiry.name}</h2>
            <p className="mt-1 text-sm text-slate-500">
              Received {formatDate(enquiry._creationTime)} at{' '}
              {new Date(enquiry._creationTime).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
              {enquiry.sourcePage ? ` from the ${enquiry.sourcePage} page` : ''}
            </p>

            {enquiry.preferredWindow && (
              <p className="mt-5 flex items-center gap-2.5 rounded-xl border border-[#D6B265]/55 bg-[#FEF9EC] px-4 py-3 text-sm font-bold text-[#78530D]">
                <CalendarClock className="w-4 h-4 shrink-0 text-[#9A6B16]" />
                <span>Preferred inspection time: {enquiry.preferredWindow}</span>
              </p>
            )}

            <h3 className="mt-5 text-xs font-bold uppercase tracking-wider text-slate-500">Client message</h3>
            <div className="mt-2 rounded-xl border border-slate-200/80 bg-slate-50/80 p-4">
              <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">{enquiry.message}</p>
            </div>
          </Card>

          {/* Linked Property Card */}
          {(listing || enquiry.propertyRef) && (
            <Card className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4">
              <span className="w-20 h-16 shrink-0 rounded-xl overflow-hidden bg-slate-100 ring-1 ring-slate-200/70 grid place-items-center">
                {listing?.photoUrls[0] ? (
                  <img src={listing.photoUrls[0]} alt="" className="w-full h-full object-cover" />
                ) : (
                  <Building2 className="w-5 h-5 text-slate-400" />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-mono text-xs font-bold text-[#1E40AF]">{enquiry.propertyRef}</p>
                <p className="mt-0.5 text-sm font-extrabold text-slate-900 truncate">
                  {listing?.title ?? enquiry.propertyTitle ?? 'Property'}
                </p>
                {listing ? (
                  <p className="mt-0.5 text-xs text-slate-600 truncate">
                    Listed by {[listing.attributionName, listing.attributionCompany].filter(Boolean).join(', ') || 'the office'}
                    {listing.attributionPhone ? ` · ${listing.attributionPhone}` : ''}
                  </p>
                ) : (
                  <p className="mt-0.5 text-xs text-slate-500">This property is no longer in the system.</p>
                )}
              </div>
              {listing && (
                <button
                  type="button"
                  onClick={() => onOpenProperty(listing._id)}
                  className="min-h-10 px-4 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 hover:border-[#1E40AF] hover:text-[#1E40AF] transition-colors shrink-0 self-start sm:self-center cursor-pointer"
                >
                  Open property
                </button>
              )}
            </Card>
          )}

          {/* Follow-up & Office Notes Card */}
          <Card className="p-5 sm:p-6">
            <h3 className="text-sm font-extrabold text-slate-900">Follow-up workflow</h3>
            <p className="mt-0.5 text-xs text-slate-500">Update the enquiry stage so the rest of the office knows its progress.</p>
            <div className="mt-3.5 flex flex-wrap gap-2" role="group" aria-label="Enquiry status">
              {statusOrder.map((status) => {
                const active = enquiry.status === status;
                return (
                  <button
                    key={status}
                    type="button"
                    disabled={busy || active}
                    onClick={() => setStatus(status)}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-1.5 min-h-10 px-4 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#0B1F3A] text-white border-[#0B1F3A]'
                        : 'bg-white text-slate-700 border-slate-300 hover:border-[#1E40AF] hover:text-[#1E40AF]'
                    }`}
                  >
                    {active && <Check className="w-3.5 h-3.5 text-[#D6B265]" />}
                    {enquiryStatusMeta[status].label}
                  </button>
                );
              })}
            </div>

            <label className="block mt-6">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Office notes (private to staff)
              </span>
              <textarea
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                rows={4}
                placeholder="e.g. Called on Monday, inspection set for Saturday 10am. Realtor informed."
                className={`mt-1.5 ${inputClass} h-auto py-3`}
              />
            </label>

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                {enquiry.handledBy ? `Last updated by ${enquiry.handledBy}, ${timeAgo(enquiry.updatedAt)}` : 'Not handled yet'}
              </p>
              <button
                type="button"
                disabled={busy || notes === (enquiry.staffNotes ?? '')}
                onClick={() =>
                  run(async () => {
                    await update({ id: enquiry._id, staffNotes: notes });
                    return 'Notes saved.';
                  })
                }
                className="min-h-10 px-4 rounded-xl bg-[#1E40AF] text-white text-xs font-bold hover:bg-[#17358F] disabled:opacity-40 transition-colors cursor-pointer"
              >
                Save notes
              </button>
            </div>
          </Card>
        </div>

        {/* Contact & Actions Stack */}
        <div className="grid md:grid-cols-2 2xl:grid-cols-1 gap-5 items-start">
          <section className="rounded-2xl bg-[#0B1F3A] text-white p-5 shadow-[0_10px_28px_-14px_rgba(8,23,48,0.45)]">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#D6B265]">Client contact</p>
            <div className="mt-3 flex items-center gap-3">
              <Avatar name={enquiry.name} size={44} />
              <div className="min-w-0">
                <p className="font-extrabold text-white truncate">{enquiry.name}</p>
                <p className="text-xs text-blue-200 truncate">{enquiry.type}</p>
              </div>
            </div>

            <dl className="mt-5 pt-4 border-t border-white/10 space-y-2.5 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-blue-200/80 shrink-0">Phone</dt>
                <dd className="font-mono font-semibold text-white text-right break-all">{enquiry.phone}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-blue-200/80 shrink-0">Email</dt>
                <dd className="font-semibold text-white text-right break-all">{enquiry.email}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-blue-200/80 shrink-0">Received</dt>
                <dd className="font-semibold text-white">{formatDate(enquiry._creationTime)}</dd>
              </div>
            </dl>

            <div className="mt-5 grid gap-2.5">
              <a
                href={`tel:${enquiry.phone.replace(/\s/g, '')}`}
                className="flex items-center justify-center gap-2 min-h-11 rounded-xl bg-[#1E40AF] text-sm font-bold text-white hover:bg-[#1D4ED8] transition-colors"
              >
                <Phone className="w-4 h-4" />
                Call {firstName}
              </a>
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={whatsappLink(enquiry.phone)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-1.5 min-h-11 rounded-xl bg-white/10 text-xs font-bold text-white hover:bg-white/15 transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  WhatsApp
                </a>
                <a
                  href={`mailto:${enquiry.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(`Dear ${firstName},\n\n`)}`}
                  className="flex items-center justify-center gap-1.5 min-h-11 rounded-xl bg-white/10 text-xs font-bold text-white hover:bg-white/15 transition-colors"
                >
                  <Mail className="w-4 h-4" />
                  Email
                </a>
              </div>
            </div>
          </section>

          <Card className="overflow-hidden">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (window.confirm('Delete this enquiry permanently?')) {
                  run(async () => {
                    await remove({ id: enquiry._id });
                    onDeleted();
                  });
                }
              }}
              className="w-full flex items-center gap-3 p-4 text-left text-rose-700 hover:bg-rose-50 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <span className="grid place-items-center w-10 h-10 rounded-xl bg-rose-50 shrink-0">
                <Trash2 className="w-4 h-4" />
              </span>
              <span>
                <span className="block text-sm font-bold">Delete enquiry</span>
                <span className="block text-xs text-slate-500">Permanently remove from inbox</span>
              </span>
            </button>
          </Card>
        </div>
      </div>
    </div>
  );
}
