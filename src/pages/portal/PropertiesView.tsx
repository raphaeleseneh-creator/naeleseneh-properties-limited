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
  MessageCircle,
  MessagesSquare,
  Pencil,
  Phone,
  Plus,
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
  ListSkeleton,
  Notice,
  Pill,
  SearchBox,
  availabilityOptions,
  formatDate,
  inputClass,
  listingStatus,
  useRunner,
  useWideScreen,
  whatsappLink,
  type Availability,
  type Enquiry,
  type Listing,
  type Me,
} from './shared';

const filters = [
  { id: 'all', label: 'All properties', chip: 'All' },
  { id: 'live', label: 'Live on website', chip: 'Live' },
  { id: 'pending_review', label: 'Awaiting review', chip: 'Review' },
  { id: 'available', label: 'Available', chip: 'Available' },
  { id: 'changes_requested', label: 'Changes requested', chip: 'Changes' },
  { id: 'rejected', label: 'Rejected', chip: 'Rejected' },
  { id: 'closed', label: 'Sold, rented or leased', chip: 'Closed' },
] as const;
type Filter = (typeof filters)[number]['id'];

const quickFilters: Filter[] = ['all', 'live', 'pending_review', 'available'];

function matches(item: Listing, filter: Filter) {
  switch (filter) {
    case 'all':
      return true;
    case 'live':
      return item.moderationStatus === 'approved';
    case 'available':
      return item.moderationStatus === 'approved' && item.availability === 'Available';
    case 'closed':
      return item.moderationStatus === 'approved' && ['Sold', 'Rented', 'Leased'].includes(item.availability);
    default:
      return item.moderationStatus === filter;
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
  onAddProperty,
}: {
  me: Me;
  listings: Listing[] | undefined;
  enquiries: Enquiry[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onOpenEnquiries: (propertyRef: string) => void;
  onAddProperty?: () => void;
}) {
  const isStaff = me.role === 'staff';
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (listings ?? []).filter(
      (item) =>
        matches(item, filter) &&
        (!term ||
          `${item.title} ${item.area} ${item.city} ${item.referenceCode ?? ''} ${item.attributionName ?? ''} ${item.attributionCompany ?? ''}`
            .toLowerCase()
            .includes(term)),
    );
  }, [listings, search, filter]);

  const wide = useWideScreen();
  const selected =
    (listings ?? []).find((item) => item._id === selectedId) ?? (wide ? shown[0] ?? null : null);

  // Keep state synced on wide screens when initial default is shown.
  useEffect(() => {
    if (!selectedId && shown.length > 0 && wide) onSelect(shown[0]._id);
  }, [selectedId, shown, wide, onSelect]);

  return (
    <div className="lg:grid lg:grid-cols-[340px_minmax(0,1fr)] xl:grid-cols-[380px_minmax(0,1fr)] lg:h-full">
      {/* Master List Pane */}
      <aside className={`${selected ? 'hidden lg:flex' : 'flex'} flex-col lg:min-h-0 bg-slate-50/80 lg:border-r border-slate-200`}>
        <div className="p-4 sm:p-5 space-y-3 border-b border-slate-200 bg-white">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-extrabold text-slate-950">{isStaff ? 'Properties' : 'My properties'}</h2>
              <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700 tabular-nums">
                {shown.length}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <select
                aria-label="Filter properties"
                value={filter}
                onChange={(event) => setFilter(event.target.value as Filter)}
                className="h-8 max-w-[145px] rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-bold text-slate-700 focus:border-[#1E40AF] focus:outline-none cursor-pointer"
              >
                {filters.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
              {onAddProperty && (
                <button
                  type="button"
                  onClick={onAddProperty}
                  className="sm:hidden inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-[#1E40AF] text-white text-xs font-bold hover:bg-[#17358F] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              )}
            </div>
          </div>

          <SearchBox value={search} onChange={setSearch} placeholder="Search title, area, ref or realtor" />

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
            {quickFilters.map((id) => {
              const meta = filters.find((f) => f.id === id)!;
              const active = filter === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFilter(id)}
                  className={`h-8 px-3 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                    active ? 'bg-[#0B1F3A] text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900'
                  }`}
                >
                  {meta.chip}
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:flex-1 lg:overflow-y-auto">
          {listings === undefined ? (
            <ListSkeleton label="Loading properties…" />
          ) : shown.length === 0 ? (
            <EmptyState
              icon={Building2}
              title="No properties here"
              body={listings.length ? 'Try clearing your search or switching filters.' : 'Properties you publish will appear here.'}
              action={
                !listings.length && onAddProperty ? (
                  <button
                    type="button"
                    onClick={onAddProperty}
                    className="inline-flex items-center gap-2 min-h-10 px-4 rounded-xl bg-[#1E40AF] text-white text-xs font-bold hover:bg-[#17358F] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Add property
                  </button>
                ) : (
                  listings.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch('');
                        setFilter('all');
                      }}
                      className="inline-flex items-center min-h-9 px-3.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:border-[#1E40AF] cursor-pointer"
                    >
                      Reset filters
                    </button>
                  )
                )
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-2.5 p-3 sm:p-4 lg:p-3">
              {shown.map((item) => {
                const status = listingStatus(item);
                const active = item._id === selected?._id;
                return (
                  <button
                    key={item._id}
                    type="button"
                    onClick={() => onSelect(item._id)}
                    aria-current={active ? 'true' : undefined}
                    className={`group relative w-full text-left flex gap-3.5 rounded-2xl border p-3 transition-all cursor-pointer ${
                      active
                        ? 'bg-white border-[#1E40AF] shadow-[0_6px_20px_-10px_rgba(30,64,175,0.28)] ring-1 ring-[#1E40AF]/20'
                        : 'bg-white border-slate-200/80 hover:border-slate-300 hover:shadow-xs'
                    }`}
                  >
                    <span className="relative w-[72px] h-[72px] shrink-0 rounded-xl overflow-hidden bg-slate-100 ring-1 ring-slate-200/70 grid place-items-center">
                      {item.photoUrls[0] ? (
                        <img src={item.photoUrls[0]} alt="" loading="lazy" className="w-full h-full object-cover" />
                      ) : (
                        <ImagePlus className="w-5 h-5 text-slate-400" />
                      )}
                      {item.featured && (
                        <span className="absolute bottom-1 left-1 grid place-items-center w-5 h-5 rounded-full bg-[#D6B265] shadow-xs">
                          <Star className="w-3 h-3 text-white fill-white" />
                        </span>
                      )}
                    </span>
                    <span className="min-w-0 flex-1 flex flex-col justify-between">
                      <span>
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-mono font-semibold text-slate-500 truncate">
                            {item.referenceCode ?? transactionLabel[item.transactionType]}
                          </span>
                          <Pill tone={status.tone}>{status.label}</Pill>
                        </span>
                        <span className="mt-1 block text-sm font-extrabold text-slate-900 line-clamp-1 group-hover:text-[#1E40AF] transition-colors">
                          {item.title}
                        </span>
                        <span className="block text-xs text-slate-500 truncate">
                          {item.area}, {item.city}
                        </span>
                      </span>
                      <span className="mt-1.5 block text-xs font-extrabold text-[#1E40AF] tabular-nums truncate">
                        {item.priceDisplay}
                        {item.priceCadence && <span className="font-normal text-slate-500"> {item.priceCadence}</span>}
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
            <EmptyState icon={Building2} title="Select a property" body="Choose a property from the list to inspect details, photos and review controls." />
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ icon: Icon, value, label }: { icon: React.ComponentType<{ className?: string }>; value: React.ReactNode; label: string }) {
  return (
    <div className="flex items-center gap-3 min-w-0 rounded-xl bg-slate-50 border border-slate-200/70 p-3">
      <span className="grid place-items-center w-9 h-9 shrink-0 rounded-lg bg-[#EFF6FF] text-[#1E40AF]">
        <Icon className="w-4 h-4" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-extrabold text-slate-900 truncate">{value}</span>
        <span className="block text-xs text-slate-500 truncate">{label}</span>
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
  const features = showAllFeatures ? listing.features : listing.features.slice(0, 8);

  if (editing) {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto">
        <button
          type="button"
          onClick={() => setEditing(false)}
          className="mb-4 inline-flex items-center gap-1.5 min-h-11 px-3 -ml-3 rounded-xl text-sm font-bold text-slate-700 hover:bg-slate-200/60 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          Back to property
        </button>
        <ListingForm
          me={me}
          listing={listing}
          onCancel={() => setEditing(false)}
          onDone={(text) => {
            setEditing(false);
            setMessage({ text, error: false });
          }}
        />
      </div>
    );
  }

  const decide = (decision: 'approved' | 'rejected' | 'changes_requested', text: string) =>
    run(async () => {
      await review({ id: listing._id, decision, notes: notes.trim() || undefined });
      return text;
    });

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-5 max-w-6xl mx-auto">
      <div className="lg:hidden flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 min-h-11 px-3 -ml-3 rounded-xl text-sm font-bold text-slate-700 hover:bg-slate-200/60 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          All properties
        </button>
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 cursor-pointer"
        >
          <Pencil className="w-3.5 h-3.5" />
          Edit
        </button>
      </div>

      <Notice message={message} />

      {/* Hero Property Summary Card */}
      <Card className="overflow-hidden">
        <div className="grid md:grid-cols-[minmax(0,300px)_1fr] xl:grid-cols-[minmax(0,340px)_1fr]">
          <div className="relative aspect-[16/10] md:aspect-auto md:min-h-[240px] bg-slate-100">
            {listing.photoUrls[photo] ? (
              <img src={listing.photoUrls[photo]} alt="" className="absolute inset-0 w-full h-full object-cover" />
            ) : (
              <div className="absolute inset-0 grid place-items-center text-slate-400">
                <ImagePlus className="w-9 h-9" />
              </div>
            )}
            {listing.featured && (
              <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-[#0B1F3A]/90 backdrop-blur-xs px-3 py-1 text-xs font-bold text-[#F3D999] shadow-sm">
                <Star className="w-3.5 h-3.5 fill-[#D6B265] text-[#D6B265]" />
                Featured
              </span>
            )}
            {listing.photoUrls.length > 1 && (
              <span className="absolute bottom-3 right-3 rounded-full bg-slate-950/75 px-2.5 py-1 text-[11px] font-bold text-white tabular-nums">
                {photo + 1} / {listing.photoUrls.length}
              </span>
            )}
          </div>

          <div className="p-5 sm:p-6 flex flex-col">
            <div className="flex flex-wrap items-center gap-2">
              <Pill tone={status.tone}>{status.label}</Pill>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {listing.category} · {transactionLabel[listing.transactionType]}
              </span>
              {listing.referenceCode && (
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                  {listing.referenceCode}
                </span>
              )}
            </div>

            <h2 className="mt-3 text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950 leading-snug">
              {listing.title}
            </h2>

            <a
              href={mapsUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1.5 text-sm text-slate-600 hover:text-[#1E40AF] w-fit"
            >
              <MapPin className="w-4 h-4 text-[#1E40AF] shrink-0" />
              <span>
                {listing.area}, {listing.city}, {listing.state}
              </span>
              <span className="text-xs font-bold text-[#1E40AF]">· Open on maps</span>
            </a>

            <div className="mt-4 flex flex-wrap items-baseline gap-2">
              <span className="text-2xl font-extrabold tracking-tight text-[#1E40AF] tabular-nums">{listing.priceDisplay}</span>
              {listing.priceCadence && <span className="text-sm font-semibold text-slate-500">{listing.priceCadence}</span>}
            </div>

            <div className="mt-auto pt-5 flex flex-wrap gap-2.5">
              {live && listing.slug && (
                <a
                  href={`/properties/${listing.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 min-h-11 px-4 rounded-xl bg-[#1E40AF] text-white text-sm font-bold hover:bg-[#17358F] transition-colors"
                >
                  <ExternalLink className="w-4 h-4" />
                  View on website
                </a>
              )}
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="inline-flex items-center gap-2 min-h-11 px-4 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-800 hover:border-[#1E40AF] hover:text-[#1E40AF] transition-colors cursor-pointer"
              >
                <Pencil className="w-4 h-4" />
                Edit details
              </button>
            </div>
          </div>
        </div>
      </Card>

      {/* Main Content + Realtor/Controls Column */}
      <div className="grid 2xl:grid-cols-[minmax(0,1fr)_320px] gap-5 items-start">
        <Card className="p-5 sm:p-6 space-y-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Property specifications</p>
              <h3 className="mt-0.5 text-base font-extrabold text-slate-950 font-mono">
                {listing.referenceCode ?? 'Not yet published'}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="grid place-items-center w-10 h-10 rounded-xl bg-slate-100 text-slate-700 hover:bg-[#EFF6FF] hover:text-[#1E40AF] transition-colors cursor-pointer"
              aria-label="Edit property"
            >
              <Pencil className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Stat icon={Ruler} value={listing.landSize} label="Land / floor size" />
            <Stat icon={FileText} value={listing.titleDocument} label="Title document" />
            {listing.bedrooms !== undefined && <Stat icon={BedDouble} value={listing.bedrooms} label="Bedrooms" />}
            {listing.bathrooms !== undefined && <Stat icon={Bath} value={listing.bathrooms} label="Bathrooms" />}
          </div>

          {listing.features.length > 0 && (
            <div className="pt-5 border-t border-slate-100">
              <h4 className="text-sm font-extrabold text-slate-900">Key features</h4>
              <ul className="mt-3 flex flex-wrap gap-2">
                {features.map((feature) => (
                  <li
                    key={feature}
                    className="rounded-lg bg-slate-100 border border-slate-200/70 px-3 py-1.5 text-xs font-semibold text-slate-700"
                  >
                    {feature}
                  </li>
                ))}
              </ul>
              {listing.features.length > 8 && (
                <button
                  type="button"
                  onClick={() => setShowAllFeatures((value) => !value)}
                  className="mt-3 min-h-9 text-xs font-bold text-[#1E40AF] hover:underline cursor-pointer"
                >
                  {showAllFeatures ? 'Show fewer' : `Show all ${listing.features.length} features`}
                </button>
              )}
            </div>
          )}

          <div className="pt-5 border-t border-slate-100">
            <h4 className="text-sm font-extrabold text-slate-900">Description</h4>
            <p className="mt-2 text-sm text-slate-700 leading-relaxed whitespace-pre-line max-w-3xl">{listing.description}</p>
          </div>

          <div className="pt-5 border-t border-slate-100">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-extrabold text-slate-900">Photographs ({listing.photoUrls.length})</h4>
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="text-xs font-bold text-[#1E40AF] hover:underline cursor-pointer"
              >
                Manage photos
              </button>
            </div>
            {listing.photoUrls.length === 0 ? (
              <p className="mt-2 text-sm text-slate-500">
                No photos uploaded yet.{' '}
                <button type="button" onClick={() => setEditing(true)} className="font-bold text-[#1E40AF] underline cursor-pointer">
                  Add photos
                </button>
              </p>
            ) : (
              <ul className="mt-3 flex flex-wrap gap-2.5">
                {listing.photoUrls.map((url, index) => (
                  <li key={url}>
                    <button
                      type="button"
                      onClick={() => setPhoto(index)}
                      aria-label={`Show photo ${index + 1}`}
                      className={`block w-20 h-16 rounded-xl overflow-hidden transition-all cursor-pointer ring-2 ${
                        index === photo ? 'ring-[#1E40AF] ring-offset-2' : 'ring-transparent opacity-80 hover:opacity-100'
                      }`}
                    >
                      <img src={url} alt="" loading="lazy" className="w-full h-full object-cover" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

        {/* Secondary Stack: Side-by-side on medium/desktop screens, vertical column on wide 2xl */}
        <div className="grid md:grid-cols-2 2xl:grid-cols-1 gap-5 items-start">
          {/* Attribution & Realtor Contact Card */}
          <section className="rounded-2xl bg-[#0B1F3A] text-white p-5 shadow-[0_10px_28px_-14px_rgba(8,23,48,0.45)]">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#D6B265]">Listed by</p>
            <div className="mt-3 flex items-center gap-3">
              <Avatar name={listing.attributionName ?? listing.attributionCompany} size={44} />
              <div className="min-w-0">
                <p className="font-extrabold text-white truncate">{listing.attributionName ?? 'Company listing'}</p>
                <p className="text-xs text-blue-200 truncate">{listing.attributionCompany ?? 'Naeleseneh Properties'}</p>
              </div>
            </div>

            <dl className="mt-5 pt-4 border-t border-white/10 space-y-2.5 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-blue-200/80">Listed</dt>
                <dd className="font-semibold text-white">{formatDate(listing._creationTime)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-blue-200/80">Last updated</dt>
                <dd className="font-semibold text-white">{formatDate(listing.updatedAt)}</dd>
              </div>
              {isStaff && listing.attributionPhone && (
                <div className="flex justify-between gap-3">
                  <dt className="text-blue-200/80">Phone</dt>
                  <dd className="font-mono font-semibold text-white">{listing.attributionPhone}</dd>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <dt className="text-blue-200/80">Price</dt>
                <dd className="font-bold text-[#F3D999] tabular-nums">{listing.priceDisplay}</dd>
              </div>
            </dl>

            {isStaff && listing.attributionPhone ? (
              <div className="mt-5 grid grid-cols-2 gap-2">
                <a
                  href={`tel:${listing.attributionPhone.replace(/\s/g, '')}`}
                  className="flex items-center justify-center gap-1.5 min-h-11 rounded-xl bg-[#1E40AF] text-xs font-bold text-white hover:bg-[#1D4ED8] transition-colors"
                >
                  <Phone className="w-4 h-4" />
                  Call {listing.attributionName ? listing.attributionName.split(' ')[0] : 'realtor'}
                </a>
                <a
                  href={whatsappLink(listing.attributionPhone)}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-1.5 min-h-11 rounded-xl bg-white/10 text-xs font-bold text-white hover:bg-white/15 transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  WhatsApp
                </a>
              </div>
            ) : (
              !isStaff && (
                <p className="mt-5 rounded-xl bg-white/10 px-3.5 py-3 text-xs text-blue-100 leading-relaxed">
                  Buyers contact our office directly, and our team coordinates inspections with you.
                </p>
              )
            )}
          </section>

          {/* Status, Moderation & Actions Card */}
          <Card className="divide-y divide-slate-100 overflow-hidden">
            {live && (
              <label className="flex items-center justify-between gap-3 p-4">
                <span className="text-sm font-bold text-slate-800">Availability</span>
                <select
                  value={listing.availability}
                  disabled={busy}
                  onChange={(event) =>
                    run(async () => {
                      await setAvailability({ id: listing._id, availability: event.target.value as Availability });
                      return 'Availability updated.';
                    })
                  }
                  className={`${inputClass} h-10 w-auto text-xs font-bold cursor-pointer`}
                >
                  {availabilityOptions.map((option) => (
                    <option key={option}>{option}</option>
                  ))}
                </select>
              </label>
            )}

            {isStaff && live && (
              <div className="flex items-center justify-between gap-3 p-4">
                <span>
                  <span className="block text-sm font-bold text-slate-800">Featured on home page</span>
                  <span className="block text-xs text-slate-500">Highlighted first to visitors</span>
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={listing.featured}
                  aria-label="Featured on home page"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await setFeatured({ id: listing._id, featured: !listing.featured });
                      return listing.featured ? 'Removed from featured.' : 'Marked as featured.';
                    })
                  }
                  className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${
                    listing.featured ? 'bg-[#1E40AF]' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`absolute top-1 left-1 w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                      listing.featured ? 'translate-x-5' : ''
                    }`}
                  />
                </button>
              </div>
            )}

            {isStaff && listing.referenceCode && (
              <button
                type="button"
                onClick={() => onOpenEnquiries(listing.referenceCode!)}
                className="w-full flex items-center gap-3 p-4 text-left hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <span className="grid place-items-center w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#1E40AF] shrink-0">
                  <MessagesSquare className="w-4 h-4" />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-bold text-slate-800">Property enquiries</span>
                  <span className="block text-xs text-slate-500">
                    {enquiryCount} {enquiryCount === 1 ? 'message' : 'messages'} recorded
                  </span>
                </span>
              </button>
            )}

            {isStaff && (
              <div className="p-4 space-y-3">
                <p className="text-sm font-extrabold text-slate-900">Moderation &amp; review</p>
                {listing.reviewNotes && (
                  <p className="rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2 text-xs text-slate-600">
                    <strong className="text-slate-800">Last note:</strong> {listing.reviewNotes}
                  </p>
                )}
                <textarea
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  rows={2}
                  placeholder="Note to the realtor (optional)"
                  className={`${inputClass} h-auto py-2.5 text-xs`}
                />
                <div className="flex flex-wrap gap-2">
                  {!live && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => decide('approved', 'The property is now live.')}
                      className="inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Approve
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      decide('changes_requested', 'Changes requested. The property is hidden from the website until approved.')
                    }
                    className="min-h-10 px-3.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 hover:border-[#1E40AF] disabled:opacity-50 cursor-pointer"
                  >
                    Request changes
                  </button>
                  {listing.moderationStatus !== 'rejected' && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => decide('rejected', 'Listing rejected and hidden from the website.')}
                      className="inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-xl text-rose-700 text-xs font-bold hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  )}
                </div>
              </div>
            )}

            {!isStaff && listing.reviewNotes && listing.moderationStatus !== 'approved' && (
              <div className="p-4 bg-amber-50/60 text-sm text-slate-700">
                <span className="font-bold text-slate-900">Office note: </span>
                {listing.reviewNotes}
              </div>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (window.confirm('Permanently delete this property and its photos?')) {
                  run(async () => {
                    await remove({ id: listing._id });
                    onDeleted();
                  });
                }
              }}
              className="w-full flex items-center gap-3 p-4 text-left text-rose-700 hover:bg-rose-50 transition-colors disabled:opacity-50 cursor-pointer"
            >
              <span className="grid place-items-center w-10 h-10 rounded-xl bg-rose-50 shrink-0">
                <Trash2 className="w-4 h-4" />
              </span>
              <span className="text-sm font-bold">Delete property</span>
            </button>
          </Card>
        </div>
      </div>
    </div>
  );
}
