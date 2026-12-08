import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Home, LandPlot, Plus, Store, Upload, X } from 'lucide-react';
import { useMutation } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import { readableError } from '../../lib/errors';
import { Card, inputClass, labelClass, type Account, type Listing, type Me } from './shared';

type Category = Listing['category'];

const categoryOptions: Array<{
  value: Category;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { value: 'land', label: 'Land', description: 'Plots, estates and development parcels', icon: LandPlot },
  { value: 'residential', label: 'Residential', description: 'Homes, apartments and duplexes', icon: Home },
  { value: 'commercial', label: 'Commercial', description: 'Offices, retail and industrial assets', icon: Store },
];

const MAX_PHOTOS = 8;

function Field({ label, hint, className = '', children }: { label: string; hint?: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={`block ${className}`}>
      <span className={labelClass}>{label}</span>
      <span className="mt-1.5 block">{children}</span>
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

function SectionHeading({ step, title, subtitle }: { step: number; title: string; subtitle?: string }) {
  return (
    <div className="flex items-start gap-3">
      <span
        className="mt-0.5 grid place-items-center w-6 h-6 rounded-full bg-[#EFF6FF] text-[#1E40AF] text-xs font-extrabold ring-1 ring-[#1E40AF]/20 shrink-0"
        aria-hidden="true"
      >
        {step}
      </span>
      <div className="min-w-0">
        <h3 className="text-sm sm:text-base font-extrabold text-slate-950">{title}</h3>
        {subtitle && <p className="mt-0.5 text-xs sm:text-sm text-slate-500">{subtitle}</p>}
      </div>
    </div>
  );
}

// Creates a property, or edits one when `listing` is given.
export function ListingForm({
  me,
  realtors = [],
  listing,
  onDone,
  onCancel,
}: {
  me: Me;
  realtors?: Account[];
  listing?: Listing;
  onDone?: (message: string) => void;
  onCancel?: () => void;
}) {
  const editing = Boolean(listing);
  const [category, setCategory] = useState<Category>(listing?.category ?? 'land');
  const [files, setFiles] = useState<File[]>([]);
  const [keep, setKeep] = useState<number[]>(() => listing?.photoUrls.map((_, index) => index) ?? []);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null);
  const [ownerUserId, setOwnerUserId] = useState('');
  const generateUploadUrl = useMutation(api.listings.generateUploadUrl);
  const submit = useMutation(api.listings.submit);
  const update = useMutation(api.listings.update);
  const isStaff = me.role === 'staff';
  const realtor = isStaff ? realtors.find((user) => user._id === ownerUserId) : me;
  const limitReached = !editing && !isStaff && me.monthlyPostLimit !== undefined && me.postsThisMonth >= me.monthlyPostLimit;
  const roomForPhotos = MAX_PHOTOS - keep.length;
  const totalPhotos = keep.length + files.length;

  const previews = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files]);
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setFeedback(null);
    const form = event.currentTarget;
    const data = new FormData(form);
    try {
      const photoStorageIds: Id<'_storage'>[] = [];
      for (const file of files) {
        const uploadUrl = await generateUploadUrl({ forEdit: editing || undefined });
        const response = await fetch(uploadUrl, { method: 'POST', headers: { 'Content-Type': file.type }, body: file });
        if (!response.ok) throw new Error(`Could not upload ${file.name}`);
        const uploaded = (await response.json()) as { storageId: Id<'_storage'> };
        photoStorageIds.push(uploaded.storageId);
      }
      const details = {
        title: String(data.get('title') ?? ''),
        description: String(data.get('description') ?? ''),
        transactionType: String(data.get('transactionType')) as Listing['transactionType'],
        category,
        area: String(data.get('area') ?? ''),
        city: String(data.get('city') ?? ''),
        state: String(data.get('state') ?? ''),
        priceNumeric: Number(data.get('priceNumeric')),
        priceCadence: String(data.get('priceCadence') ?? '') || undefined,
        landSize: String(data.get('landSize') ?? ''),
        titleDocument: String(data.get('titleDocument') ?? ''),
        bedrooms: data.get('bedrooms') ? Number(data.get('bedrooms')) : undefined,
        bathrooms: data.get('bathrooms') ? Number(data.get('bathrooms')) : undefined,
        features: String(data.get('features') ?? '')
          .split('\n')
          .map((item) => item.trim())
          .filter(Boolean),
        photoStorageIds,
      };
      if (listing) {
        await update({ id: listing._id, ...details, keepPhotoIndexes: keep });
        onDone?.('Changes saved.');
        return;
      }
      const result = await submit({
        ...details,
        ownerUserId: isStaff && ownerUserId ? (ownerUserId as Id<'users'>) : undefined,
        attributionName: String(data.get('attributionName') ?? '') || undefined,
        attributionCompany: String(data.get('attributionCompany') ?? '') || undefined,
        attributionPhone: String(data.get('attributionPhone') ?? '') || undefined,
        publishNow: isStaff ? data.get('publishNow') === 'on' : false,
        termsAccepted: data.get('termsAccepted') === 'on',
      });
      form.reset();
      setFiles([]);
      setOwnerUserId('');
      const text = result.status === 'approved' ? 'The property is now live on the website.' : 'Listing saved to the review queue.';
      setFeedback({ text, error: false });
      onDone?.(text);
    } catch (error) {
      setFeedback({ text: readableError(error), error: true });
    } finally {
      setPending(false);
    }
  };

  const notice = feedback && (
    <div
      role="status"
      className={`flex items-start gap-3 rounded-xl px-4 py-3 text-sm font-medium ${
        feedback.error ? 'bg-rose-50 text-rose-900 border border-rose-200' : 'bg-emerald-50 text-emerald-900 border border-emerald-200'
      }`}
    >
      {feedback.error ? (
        <AlertCircle className="w-4 h-4 mt-0.5 text-rose-600 shrink-0" />
      ) : (
        <CheckCircle2 className="w-4 h-4 mt-0.5 text-emerald-600 shrink-0" />
      )}
      <span>{feedback.text}</span>
    </div>
  );

  if (limitReached) {
    return (
      <Card className="p-6 sm:p-7 space-y-4">
        <h2 className="text-xl font-extrabold text-slate-950">Add a property</h2>
        {notice}
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3.5 text-sm text-amber-900">
          You have reached your posting limit ({me.monthlyPostLimit}) for this month. Contact our office or view{' '}
          <a href="/subscriptions" className="font-bold underline">
            subscription plans
          </a>{' '}
          to increase your monthly allowance.
        </div>
      </Card>
    );
  }

  let visiblePhotoOrder = 0;

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <Card className="p-5 sm:p-6">
        <div className="pb-4 mb-5 border-b border-slate-100">
          <h2 className="text-xl font-extrabold tracking-tight text-slate-950">{editing ? 'Edit property' : 'Add a property'}</h2>
          <p className="mt-1 text-sm text-slate-500">
            {editing
              ? 'Updates appear on the live website immediately after saving.'
              : 'Select a property category and supply accurate pricing, location and title details.'}
          </p>
        </div>

        <SectionHeading step={1} title="Property category" subtitle="Determines how visitors discover this listing in search." />
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          {categoryOptions.map((option) => {
            const Icon = option.icon;
            const active = category === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(option.value)}
                className={`relative text-left rounded-2xl border p-4 transition-all cursor-pointer ${
                  active
                    ? 'border-[#1E40AF] bg-[#EFF6FF]/80 ring-1 ring-[#1E40AF]/25 shadow-xs'
                    : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`grid place-items-center w-10 h-10 rounded-xl ${
                      active ? 'bg-[#1E40AF] text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </span>
                  {active && <CheckCircle2 className="w-4 h-4 text-[#1E40AF]" aria-hidden="true" />}
                </div>
                <span className="block mt-3 text-sm font-extrabold text-slate-900">{option.label}</span>
                <span className="block mt-0.5 text-xs text-slate-500 leading-relaxed">{option.description}</span>
              </button>
            );
          })}
        </div>
      </Card>

      <Card className="p-5 sm:p-6 space-y-4">
        <SectionHeading step={2} title="Property information & pricing" />
        <Field label="Listing title">
          <input name="title" required placeholder="e.g. Serviced 650 sqm Corner Plot in Lekki Phase 1" defaultValue={listing?.title} className={inputClass} />
        </Field>
        <Field label="Description">
          <textarea
            name="description"
            required
            rows={5}
            placeholder="Describe the property, road access, neighbourhood landmarks and suitability…"
            defaultValue={listing?.description}
            className={`${inputClass} h-auto py-3`}
          />
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Field label="Transaction">
            <select name="transactionType" defaultValue={listing?.transactionType ?? 'sale'} className={`${inputClass} cursor-pointer`}>
              <option value="sale">For sale</option>
              <option value="rent">For rent</option>
              <option value="lease">For lease</option>
            </select>
          </Field>
          <Field label="Price (₦)">
            <input name="priceNumeric" type="number" min="1" required placeholder="e.g. 85000000" defaultValue={listing?.priceNumeric} className={inputClass} />
          </Field>
          <Field label="Price cadence">
            <input name="priceCadence" placeholder="e.g. per annum (optional)" defaultValue={listing?.priceCadence} className={inputClass} />
          </Field>
        </div>
      </Card>

      <Card className="p-5 sm:p-6 space-y-4">
        <SectionHeading step={3} title="Location & specifications" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Field label="Area / neighbourhood">
            <input name="area" required placeholder="e.g. Lekki Phase 1" defaultValue={listing?.area} className={inputClass} />
          </Field>
          <Field label="City">
            <input name="city" required placeholder="e.g. Lekki" defaultValue={listing?.city} className={inputClass} />
          </Field>
          <Field label="State">
            <input name="state" required defaultValue={listing?.state ?? 'Lagos'} className={inputClass} />
          </Field>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Field label="Size">
            <input name="landSize" placeholder="e.g. 650 sqm" required defaultValue={listing?.landSize} className={inputClass} />
          </Field>
          <Field label="Title document">
            <input name="titleDocument" placeholder="e.g. C of O, Governor's Consent" required defaultValue={listing?.titleDocument} className={inputClass} />
          </Field>
          <Field label="Bedrooms (optional)">
            <input name="bedrooms" type="number" min="0" defaultValue={listing?.bedrooms} className={inputClass} />
          </Field>
          <Field label="Bathrooms (optional)">
            <input name="bathrooms" type="number" min="0" defaultValue={listing?.bathrooms} className={inputClass} />
          </Field>
        </div>

        <Field label="Key features (one per line)" hint="Each line is displayed as a feature tag on the property page.">
          <textarea
            name="features"
            rows={4}
            placeholder={'Perimeter fencing\nPaved estate roads\n24-hour security'}
            defaultValue={listing?.features.join('\n')}
            className={`${inputClass} h-auto py-3`}
          />
        </Field>
      </Card>

      <Card className="p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <SectionHeading step={4} title="Photographs" subtitle={`Up to ${MAX_PHOTOS} images. The first image is shown as the cover photo.`} />
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700 tabular-nums shrink-0">
            {totalPhotos} / {MAX_PHOTOS}
          </span>
        </div>

        {(keep.length > 0 || previews.length > 0) && (
          <ul className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
            {listing?.photoUrls.map((url, index) => {
              if (!keep.includes(index)) return null;
              const isCover = visiblePhotoOrder++ === 0;
              return (
                <li key={url} className="relative aspect-[4/3] rounded-xl overflow-hidden bg-slate-100 ring-1 ring-slate-200">
                  <img src={url} alt="" className="w-full h-full object-cover" />
                  {isCover && (
                    <span className="absolute bottom-2 left-2 rounded-md bg-[#0B1F3A]/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#F3D999]">
                      Cover
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setKeep((current) => current.filter((item) => item !== index))}
                    className="absolute top-2 right-2 grid place-items-center w-8 h-8 rounded-full bg-white/95 shadow-sm border border-slate-200 text-slate-700 hover:text-rose-700 hover:bg-white cursor-pointer"
                    aria-label="Remove photo"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </li>
              );
            })}
            {previews.map((url, index) => {
              const isCover = visiblePhotoOrder++ === 0;
              return (
                <li key={url} className="relative aspect-[4/3] rounded-xl overflow-hidden bg-slate-100 ring-2 ring-[#1E40AF]/40">
                  <img src={url} alt="" className="w-full h-full object-cover" />
                  {isCover && (
                    <span className="absolute bottom-2 left-2 rounded-md bg-[#0B1F3A]/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#F3D999]">
                      Cover
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setFiles((current) => current.filter((_, i) => i !== index))}
                    className="absolute top-2 right-2 grid place-items-center w-8 h-8 rounded-full bg-white/95 shadow-sm border border-slate-200 text-slate-700 hover:text-rose-700 hover:bg-white cursor-pointer"
                    aria-label="Remove new photo"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {roomForPhotos - files.length > 0 && (
          <label className="mt-4 min-h-32 border-2 border-dashed border-slate-300 rounded-2xl p-5 flex flex-col items-center justify-center text-center cursor-pointer hover:border-[#1E40AF] hover:bg-[#EFF6FF]/40 transition-colors bg-slate-50/70">
            <span className="grid place-items-center w-10 h-10 rounded-xl bg-[#EFF6FF] text-[#1E40AF]">
              <Upload className="w-5 h-5" />
            </span>
            <span className="mt-2.5 text-sm font-extrabold text-slate-900">Select property photos</span>
            <span className="mt-0.5 text-xs text-slate-500">JPG, PNG, WebP or AVIF · Up to 8 MB per image</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/avif"
              multiple
              className="sr-only"
              onChange={(event) => {
                const chosen = Array.from(event.target.files ?? []);
                setFiles((current) => [...current, ...chosen].slice(0, roomForPhotos));
                event.target.value = '';
              }}
            />
          </label>
        )}
      </Card>

      {!editing && (
        <Card className="p-5 sm:p-6 space-y-4">
          <SectionHeading step={5} title="Listing attribution & publishing" />
          {isStaff && realtors.length > 0 && (
            <Field label="Assign to an approved realtor">
              <select value={ownerUserId} onChange={(event) => setOwnerUserId(event.target.value)} className={`${inputClass} cursor-pointer`}>
                <option value="">Company-owned listing</option>
                {realtors.map((user) => (
                  <option key={user._id} value={user._id}>
                    {user.name || user.email} {user.agencyName ? `— ${user.agencyName}` : ''}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {realtor ? (
            <p className="rounded-xl bg-slate-50 border border-slate-200/80 px-4 py-3 text-sm text-slate-700 leading-relaxed">
              Listed under <strong className="text-slate-900">{[realtor.name, realtor.agencyName].filter(Boolean).join(', ')}</strong>. The phone number{' '}
              <span className="font-mono font-semibold">{realtor.phone}</span> remains private to our office, which coordinates buyer enquiries.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Field label="Representative name">
                <input name="attributionName" defaultValue={me.name ?? ''} className={inputClass} />
              </Field>
              <Field label="Company">
                <input name="attributionCompany" defaultValue={me.agencyName ?? 'Naeleseneh Properties Limited'} className={inputClass} />
              </Field>
              <Field label="Contact phone (office only)">
                <input name="attributionPhone" defaultValue={me.phone ?? ''} className={inputClass} />
              </Field>
            </div>
          )}

          <div className="border-t border-slate-100 pt-4 space-y-3.5">
            {isStaff && (
              <label className="flex items-start gap-3 text-sm cursor-pointer">
                <input name="publishNow" type="checkbox" defaultChecked className="mt-1 w-4 h-4 accent-[#1E40AF]" />
                <span>
                  <strong className="text-slate-900">Publish immediately</strong>
                  <span className="block text-xs text-slate-500">Uncheck to hold this property in the review queue before going live.</span>
                </span>
              </label>
            )}
            <label className="flex items-start gap-3 text-sm cursor-pointer">
              <input name="termsAccepted" required type="checkbox" className="mt-1 w-4 h-4 accent-[#1E40AF]" />
              <span className="text-slate-700">
                I confirm that I am authorised to market this property and the supplied details are accurate.
              </span>
            </label>
          </div>
        </Card>
      )}

      {notice}

      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button
          type="submit"
          disabled={pending}
          className="min-h-12 px-6 rounded-xl bg-[#1E40AF] text-white text-sm font-extrabold hover:bg-[#17358F] disabled:opacity-60 inline-flex items-center gap-2 transition-colors cursor-pointer"
        >
          {!editing && <Plus className="w-4 h-4" />}
          {pending ? (files.length ? 'Uploading photos…' : 'Saving…') : editing ? 'Save changes' : isStaff ? 'Create listing' : 'Publish property'}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="min-h-12 px-5 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700 hover:border-slate-400 transition-colors cursor-pointer"
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
