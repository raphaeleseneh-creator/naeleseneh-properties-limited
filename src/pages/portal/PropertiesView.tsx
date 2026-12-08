import React, { useEffect, useMemo, useState } from 'react';
import {
  Bath,
  BedDouble,
  Building2,
  Check,
  ChevronLeft,
  ExternalLink,
  FileText,
  ImagePlus,
  MapPin,
  MessagesSquare,
  Pencil,
  Phone,
  Ruler,
  Star,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useMutation } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import { ListingForm } from './ListingForm';
import {
  Avatar,
  Card,
  EmptyState,
  Notice,
  Pill,
  SearchBox,
  availabilityOptions,
  formatDate,
  inputClass,
  isWideScreen,
  listingStatus,
  useRunner,
  type Availability,
  type Enquiry,
  type Listing,
  type Me,
} from './shared';

const filters = [
  { id: 'all', label: 'All properties' },
  { id: 'live', label: 'Live on website' },
  { id: 'pending_review', label: 'Awaiting review' },
  { id: 'changes_requested', label: 'Changes requested' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'available', label: 'Available' },
  { id: 'closed', label: 'Sold, rented or leased' },
] as const;
type Filter = (typeof filters)[number]['id'];

function matches(item: Listing, filter: Filter) {
  switch (filter) {
    case 'all': return true;
    case 'live': return item.moderationStatus === 'approved';
    case 'available': return item.moderationStatus === 'approved' && item.availability === 'Available';
    case 'closed': return item.moderationStatus === 'approved' && ['Sold', 'Rented', 'Leased'].includes(item.availability);
    default: return item.moderationStatus === filter;
  }
}

const transactionLabel = { sale: 'For sale', rent: 'For rent', lease: 'For lease' } as const;

export function PropertiesView({
  me,
  listings,
  enquiries,
  selectedId,
  onSelect,
  onOpenEnquiries,
}: {
  me: Me;
  listings: Listing[] | undefined;
  enquiries: Enquiry[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onOpenEnquiries: (propertyRef: string) => void;
}) {
  const isStaff = me.role === 'staff';
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (listings ?? []).filter((item) =>
      matches(item, filter) &&
      (!term || `${item.title} ${item.area} ${item.city} ${item.referenceCode ?? ''} ${item.attributionName ?? ''} ${item.attributionCompany ?? ''}`.toLowerCase().includes(term)));
  }, [listings, search, filter]);
  const selected = (listings ?? []).find((item) => item._id === selectedId) ?? null;

  // On wide screens always show a property rather than an empty panel.
  useEffect(() => {
    if (!selectedId && shown.length > 0 && isWideScreen()) onSelect(shown[0]._id);
  }, [selectedId, shown, onSelect]);

  return (
    <div className="lg:grid lg:grid-cols-[340px_minmax(0,1fr)] lg:h-full">
      <aside className={`${selected ? 'hidden lg:flex' : 'flex'} flex-col lg:min-h-0 bg-[#F7F8FC] lg:border-r border-[#E6E8F2]`}>
        <div className="p-4 sm:p-5 space-y-3 border-b border-[#E6E8F2]">
          <h2 className="text-lg font-extrabold text-slate-950">{isStaff ? 'Properties' : 'My properties'}</h2>
          <SearchBox value={search} onChange={setSearch} placeholder="Search title, area, realtor" />
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-semibold text-slate-500">{shown.length} {shown.length === 1 ? 'property' : 'properties'}</p>
            <select aria-label="Filter properties" value={filter} onChange={(event) => setFilter(event.target.value as Filter)} className="h-8 rounded-lg bg-transparent text-xs font-bold text-slate-800 focus:outline-none">
              {filters.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
          </div>
        </div>
        <div className="lg:flex-1 lg:overflow-y-auto p-3 space-y-2">
          {listings === undefined ? (
            <p className="p-6 text-sm text-slate-500">Loading properties…</p>
          ) : shown.length === 0 ? (
            <EmptyState icon={Building2} title="No properties here" body={listings.length ? 'Try another search or filter.' : 'Properties you add will appear here.'} />
          ) : shown.map((item) => {
            const status = listingStatus(item);
            const active = item._id === selectedId;
            return (
              <button
                key={item._id}
                type="button"
                onClick={() => onSelect(item._id)}
                aria-current={active ? 'true' : undefined}
                className={`w-full text-left flex gap-3 rounded-2xl p-3 transition-colors ${active ? 'bg-white shadow-[0_4px_16px_rgba(15,23,42,0.08)] ring-1 ring-[#E6E8F2]' : 'hover:bg-white/70'}`}
              >
                <span className="relative w-16 h-16 shrink-0 rounded-xl overflow-hidden bg-slate-200">
                  {item.photoUrls[0] ? <img src={item.photoUrls[0]} alt="" loading="lazy" className="w-full h-full object-cover" /> : <ImagePlus className="w-5 h-5 m-auto mt-5 text-slate-400" />}
                  {item.featured && <span className="absolute bottom-1 left-1 grid place-items-center w-5 h-5 rounded-full bg-[#D6B265]"><Star className="w-3 h-3 text-white fill-white" /></span>}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-start justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900 line-clamp-2">{item.title}</span>
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500 truncate">{item.area}, {item.city}</span>
                  <span className="mt-1.5 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700 truncate">{item.priceDisplay}</span>
                    <Pill tone={status.tone}>{status.label}</Pill>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </aside>

      <div className={`${selected ? 'block' : 'hidden lg:block'} lg:min-h-0 lg:overflow-y-auto`}>
        {selected ? (
          <PropertyDetail
            key={selected._id}
            me={me}
            listing={selected}
            enquiryCount={selected.referenceCode ? enquiries.filter((item) => item.propertyRef === selected.referenceCode).length : 0}
            onBack={() => onSelect(null)}
            onDeleted={() => onSelect(null)}
            onOpenEnquiries={onOpenEnquiries}
          />
        ) : (
          <div className="h-full grid place-items-center p-10">
            <EmptyState icon={Building2} title="Select a property" body="Choose a property from the list to see and manage it." />
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ icon: Icon, value, label }: { icon: React.ComponentType<{ className?: string }>; value: React.ReactNode; label: string }) {
  return (
    <div className="flex items-center gap-3 min-w-0">
      <span className="grid place-items-center w-10 h-10 shrink-0 rounded-xl bg-[#F1F3F9] text-slate-700"><Icon className="w-4.5 h-4.5" /></span>
      <span className="min-w-0">
        <span className="block text-sm font-extrabold text-slate-900 truncate">{value}</span>
        <span className="block text-xs text-slate-500">{label}</span>
      </span>
    </div>
  );
}

function PropertyDetail({
  me,
  listing,
  enquiryCount,
  onBack,
  onDeleted,
  onOpenEnquiries,
}: {
  me: Me;
  listing: Listing;
  enquiryCount: number;
  onBack: () => void;
  onDeleted: () => void;
  onOpenEnquiries: (propertyRef: string) => void;
}) {
  const isStaff = me.role === 'staff';
  const review = useMutation(api.listings.review);
  const remove = useMutation(api.listings.remove);
  const setAvailability = useMutation(api.listings.setAvailability);
  const setFeatured = useMutation(api.listings.setFeatured);
  const { busy, message, setMessage, run } = useRunner();
  const [editing, setEditing] = useState(false);
  const [photo, setPhoto] = useState(0);
  const [showAllFeatures, setShowAllFeatures] = useState(false);
  const [notes, setNotes] = useState(listing.reviewNotes ?? '');
  const status = listingStatus(listing);
  const live = listing.moderationStatus === 'approved';
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${listing.area}, ${listing.city}, ${listing.state}`)}`;
  const features = showAllFeatures ? listing.features : listing.features.slice(0, 6);

  if (editing) {
    return (
      <div className="p-4 sm:p-6 xl:p-8 max-w-4xl">
        <button onClick={() => setEditing(false)} className="mb-4 inline-flex items-center gap-1 text-sm font-bold text-slate-600 hover:text-slate-900"><ChevronLeft className="w-4 h-4" />Back to property</button>
        <ListingForm me={me} listing={listing} onCancel={() => setEditing(false)} onDone={(text) => { setEditing(false); setMessage({ text, error: false }); }} />
      </div>
    );
  }

  const decide = (decision: 'approved' | 'rejected' | 'changes_requested', text: string) =>
    run(async () => { await review({ id: listing._id, decision, notes: notes.trim() || undefined }); return text; });

  return (
    <div className="p-4 sm:p-6 xl:p-8 space-y-5">
      <button onClick={onBack} className="lg:hidden inline-flex items-center gap-1 text-sm font-bold text-slate-600"><ChevronLeft className="w-4 h-4" />All properties</button>
      <Notice message={message} />

      <Card className="overflow-hidden">
        <div className="grid md:grid-cols-[minmax(0,320px)_1fr]">
          <div className="relative h-56 md:h-full min-h-56 bg-slate-100">
            {listing.photoUrls[photo] ? <img src={listing.photoUrls[photo]} alt="" className="absolute inset-0 w-full h-full object-cover" /> : <ImagePlus className="absolute inset-0 m-auto w-8 h-8 text-slate-300" />}
            {listing.featured && <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-[#8A6A1F]"><Star className="w-3 h-3 fill-[#D6B265] text-[#D6B265]" />Featured</span>}
          </div>
          <div className="p-5 sm:p-6 flex flex-col">
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone={status.tone}>{status.label}</Pill>
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">{listing.category} · {transactionLabel[listing.transactionType]}</span>
            </div>
            <h1 className="mt-3 text-xl sm:text-2xl font-extrabold text-slate-950 leading-tight">{listing.title}</h1>
            <a href={mapsUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-[#1E40AF]"><MapPin className="w-4 h-4" />{listing.area}, {listing.city}, {listing.state}<span className="text-xs font-semibold text-[#1E40AF]">· Open on maps</span></a>
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
              <span className="font-extrabold text-slate-900 text-lg">{listing.priceDisplay}{listing.priceCadence && <span className="text-sm font-semibold text-slate-500"> {listing.priceCadence}</span>}</span>
            </div>
            <div className="mt-auto pt-5 flex flex-wrap gap-2">
              {live && listing.slug && (
                <a href={`/properties/${listing.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#1E40AF] text-white text-sm font-bold hover:bg-[#17358F]"><ExternalLink className="w-4 h-4" />View on website</a>
              )}
              <button onClick={() => setEditing(true)} className="inline-flex items-center gap-2 h-10 px-4 rounded-xl border border-[#DCDFEA] bg-white text-sm font-bold text-slate-800 hover:border-[#1E40AF]"><Pencil className="w-4 h-4" />Edit details</button>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid xl:grid-cols-[minmax(0,1fr)_300px] gap-5 items-start">
        <Card className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-extrabold text-slate-900">{listing.referenceCode ?? 'Not yet published'}</h2>
            <button onClick={() => setEditing(true)} className="grid place-items-center w-8 h-8 rounded-lg bg-[#F1F3F9] text-slate-600 hover:text-[#1E40AF]" aria-label="Edit property"><Pencil className="w-3.5 h-3.5" /></button>
          </div>
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-slate-100">
            <Stat icon={Ruler} value={listing.landSize} label="Size" />
            <Stat icon={FileText} value={listing.titleDocument} label="Title document" />
            {listing.bedrooms !== undefined && <Stat icon={BedDouble} value={listing.bedrooms} label="Bedrooms" />}
            {listing.bathrooms !== undefined && <Stat icon={Bath} value={listing.bathrooms} label="Bathrooms" />}
          </div>

          {listing.features.length > 0 && (
            <div className="mt-5">
              <h3 className="text-sm font-extrabold text-slate-900">Features</h3>
              <ul className="mt-3 flex flex-wrap gap-2">
                {features.map((feature) => <li key={feature} className="rounded-lg bg-[#F1F3F9] px-3 py-1.5 text-xs font-semibold text-slate-700">{feature}</li>)}
              </ul>
              {listing.features.length > 6 && (
                <button onClick={() => setShowAllFeatures((value) => !value)} className="mt-3 text-xs font-bold text-[#1E40AF]">{showAllFeatures ? 'Show fewer' : `Show all ${listing.features.length} features`}</button>
              )}
            </div>
          )}

          <div className="mt-5">
            <h3 className="text-sm font-extrabold text-slate-900">Description</h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed whitespace-pre-line">{listing.description}</p>
          </div>

          <div className="mt-5">
            <h3 className="text-sm font-extrabold text-slate-900">Photo overview</h3>
            {listing.photoUrls.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">No photos yet. <button onClick={() => setEditing(true)} className="font-bold text-[#1E40AF]">Add photos</button></p>
            ) : (
              <ul className="mt-3 flex flex-wrap gap-2.5">
                {listing.photoUrls.map((url, index) => (
                  <li key={url}>
                    <button onClick={() => setPhoto(index)} aria-label={`Show photo ${index + 1}`} className={`block w-20 h-16 rounded-xl overflow-hidden ring-2 ${index === photo ? 'ring-[#1E40AF]' : 'ring-transparent'}`}>
                      <img src={url} alt="" loading="lazy" className="w-full h-full object-cover" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

        <div className="space-y-5">
          <section className="rounded-2xl bg-[#0B1F3A] text-white p-5">
            <div className="flex items-center gap-3">
              <Avatar name={listing.attributionName ?? listing.attributionCompany} size={44} />
              <div className="min-w-0">
                <p className="font-bold truncate">{listing.attributionName ?? 'Company listing'}</p>
                <p className="text-xs text-slate-300 truncate">{listing.attributionCompany ?? 'Naeleseneh Properties'}</p>
              </div>
            </div>
            <dl className="mt-5 space-y-2.5 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-slate-400">Listed</dt><dd className="font-semibold">{formatDate(listing._creationTime)}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-slate-400">Last updated</dt><dd className="font-semibold">{formatDate(listing.updatedAt)}</dd></div>
              {isStaff && listing.attributionPhone && <div className="flex justify-between gap-3"><dt className="text-slate-400">Contact</dt><dd className="font-semibold">{listing.attributionPhone}</dd></div>}
              <div className="flex justify-between gap-3"><dt className="text-slate-400">Price</dt><dd className="font-semibold">{listing.priceDisplay}</dd></div>
            </dl>
            {isStaff && listing.attributionPhone ? (
              <a href={`tel:${listing.attributionPhone.replace(/\s/g, '')}`} className="mt-5 flex items-center justify-center gap-2 h-11 rounded-xl bg-[#3B5BDB] text-sm font-bold hover:bg-[#3451C7]"><Phone className="w-4 h-4" />Call {listing.attributionName ? listing.attributionName.split(' ')[0] : 'contact'}</a>
            ) : !isStaff && (
              <p className="mt-5 rounded-xl bg-white/10 px-3 py-2.5 text-xs text-slate-300">Buyers contact our office, and the office passes enquiries on to you.</p>
            )}
          </section>

          <Card className="divide-y divide-slate-100">
            {live && (
              <label className="flex items-center justify-between gap-3 p-4">
                <span className="text-sm font-bold text-slate-800">Availability</span>
                <select value={listing.availability} disabled={busy} onChange={(event) => run(async () => { await setAvailability({ id: listing._id, availability: event.target.value as Availability }); return 'Availability updated.'; })} className={`${inputClass} h-9 w-auto text-xs font-bold`}>
                  {availabilityOptions.map((option) => <option key={option}>{option}</option>)}
                </select>
              </label>
            )}
            {isStaff && live && (
              <div className="flex items-center justify-between gap-3 p-4">
                <span>
                  <span className="block text-sm font-bold text-slate-800">Featured on home page</span>
                  <span className="block text-xs text-slate-500">Shown first to visitors</span>
                </span>
                <button role="switch" aria-checked={listing.featured} aria-label="Featured on home page" disabled={busy} onClick={() => run(async () => { await setFeatured({ id: listing._id, featured: !listing.featured }); return listing.featured ? 'Removed from featured.' : 'Marked as featured.'; })} className={`relative w-11 h-6 rounded-full transition-colors ${listing.featured ? 'bg-[#1E40AF]' : 'bg-slate-300'}`}>
                  <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${listing.featured ? 'translate-x-5' : ''}`} />
                </button>
              </div>
            )}
            {isStaff && listing.referenceCode && (
              <button onClick={() => onOpenEnquiries(listing.referenceCode!)} className="w-full flex items-center gap-3 p-4 text-left hover:bg-slate-50">
                <span className="grid place-items-center w-9 h-9 rounded-xl bg-[#E8EDFB] text-[#1E40AF]"><MessagesSquare className="w-4 h-4" /></span>
                <span className="flex-1"><span className="block text-sm font-bold text-slate-800">Enquiries</span><span className="block text-xs text-slate-500">{enquiryCount} for this property</span></span>
              </button>
            )}
            {isStaff && (
              <div className="p-4 space-y-3">
                <p className="text-sm font-bold text-slate-800">Review</p>
                {listing.reviewNotes && <p className="text-xs text-slate-500">Last note: {listing.reviewNotes}</p>}
                <textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={2} placeholder="Note to the realtor (optional)" className={`${inputClass} h-auto py-2 text-xs`} />
                <div className="flex flex-wrap gap-2">
                  {!live && <button disabled={busy} onClick={() => decide('approved', 'The property is now live.')} className="inline-flex items-center gap-1 h-9 px-3 rounded-lg bg-emerald-600 text-white text-xs font-bold disabled:opacity-50"><Check className="w-3.5 h-3.5" />Approve</button>}
                  <button disabled={busy} onClick={() => decide('changes_requested', 'Changes requested. The property is hidden from the website until approved.')} className="h-9 px-3 rounded-lg border border-[#DCDFEA] text-xs font-bold disabled:opacity-50">Request changes</button>
                  {listing.moderationStatus !== 'rejected' && <button disabled={busy} onClick={() => decide('rejected', 'Listing rejected and hidden from the website.')} className="inline-flex items-center gap-1 h-9 px-3 rounded-lg text-rose-700 text-xs font-bold hover:bg-rose-50 disabled:opacity-50"><XCircle className="w-3.5 h-3.5" />Reject</button>}
                </div>
              </div>
            )}
            {!isStaff && listing.reviewNotes && listing.moderationStatus !== 'approved' && (
              <p className="p-4 text-sm text-slate-600"><span className="font-bold text-slate-800">Office note: </span>{listing.reviewNotes}</p>
            )}
            <button disabled={busy} onClick={() => { if (window.confirm('Permanently delete this property and its photos?')) run(async () => { await remove({ id: listing._id }); onDeleted(); }); }} className="w-full flex items-center gap-3 p-4 text-left text-rose-700 hover:bg-rose-50 rounded-b-2xl disabled:opacity-50">
              <span className="grid place-items-center w-9 h-9 rounded-xl bg-rose-50"><Trash2 className="w-4 h-4" /></span>
              <span className="text-sm font-bold">Delete property</span>
            </button>
          </Card>
        </div>
      </div>
    </div>
  );
}
