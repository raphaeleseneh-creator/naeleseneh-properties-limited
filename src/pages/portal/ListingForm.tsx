import React, { useEffect, useMemo, useState } from 'react';
import { Home, LandPlot, Plus, Store, Upload, X } from 'lucide-react';
import { useMutation } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import { readableError } from '../../lib/errors';
import { Card, inputClass, labelClass, type Account, type Listing, type Me } from './shared';

type Category = Listing['category'];

const categoryOptions: Array<{ value: Category; label: string; description: string; icon: React.ComponentType<{ className?: string }> }> = [
  { value: 'land', label: 'Land', description: 'Plots, estates and development parcels', icon: LandPlot },
  { value: 'residential', label: 'Residential', description: 'Homes, apartments and duplexes', icon: Home },
  { value: 'commercial', label: 'Commercial', description: 'Offices, retail and industrial assets', icon: Store },
];

const MAX_PHOTOS = 8;

function Field({ label, className = '', children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={`block ${className}`}>
      <span className={labelClass}>{label}</span>
      <span className="mt-1.5 block">{children}</span>
    </label>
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
  const [message, setMessage] = useState<string | null>(null);
  const [ownerUserId, setOwnerUserId] = useState('');
  const generateUploadUrl = useMutation(api.listings.generateUploadUrl);
  const submit = useMutation(api.listings.submit);
  const update = useMutation(api.listings.update);
  const isStaff = me.role === 'staff';
  const realtor = isStaff ? realtors.find((user) => user._id === ownerUserId) : me;
  const limitReached = !editing && !isStaff && me.monthlyPostLimit !== undefined && me.postsThisMonth >= me.monthlyPostLimit;
  const roomForPhotos = MAX_PHOTOS - keep.length;

  const previews = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files]);
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setMessage(null);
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
        features: String(data.get('features') ?? '').split('\n').map((item) => item.trim()).filter(Boolean),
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
      setMessage(text);
      onDone?.(text);
    } catch (error) {
      setMessage(readableError(error));
    } finally {
      setPending(false);
    }
  };

  const notice = message && <p role="status" className="rounded-xl bg-[#E8EDFB] px-4 py-3 text-sm text-[#17358F]">{message}</p>;

  if (limitReached) {
    return (
      <Card className="p-6 space-y-4">
        <h2 className="text-xl font-extrabold text-slate-950">Add a property</h2>
        {notice}
        <p className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-900">You have reached your posting limit for this month. Contact the office to post more.</p>
      </Card>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <Card className="p-5 sm:p-6">
        <h2 className="text-lg font-extrabold text-slate-950">{editing ? 'Edit property' : 'Add a property'}</h2>
        <p className="mt-1 text-sm text-slate-500">{editing ? 'Changes appear on the website as soon as you save.' : 'Choose a category, then complete the listing.'}</p>
        <div className="mt-5 grid sm:grid-cols-3 gap-3">
          {categoryOptions.map((option) => {
            const Icon = option.icon;
            const active = category === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(option.value)}
                className={`text-left rounded-2xl border p-4 transition-colors ${active ? 'border-[#1E40AF] bg-[#E8EDFB]' : 'border-[#E6E8F2] bg-white hover:border-slate-300'}`}
              >
                <span className={`grid place-items-center w-9 h-9 rounded-xl ${active ? 'bg-[#1E40AF] text-white' : 'bg-slate-100 text-slate-600'}`}><Icon className="w-4.5 h-4.5" /></span>
                <span className="block mt-3 text-sm font-extrabold text-slate-900">{option.label}</span>
                <span className="block mt-0.5 text-xs text-slate-500">{option.description}</span>
              </button>
            );
          })}
        </div>
      </Card>

      <Card className="p-5 sm:p-6 space-y-4">
        <h3 className="text-sm font-extrabold text-slate-900">Property information</h3>
        <Field label="Listing title"><input name="title" required defaultValue={listing?.title} className={inputClass} /></Field>
        <Field label="Description"><textarea name="description" required rows={5} defaultValue={listing?.description} className={`${inputClass} h-auto py-3`} /></Field>
        <div className="grid sm:grid-cols-3 gap-4">
          <Field label="Transaction">
            <select name="transactionType" defaultValue={listing?.transactionType ?? 'sale'} className={inputClass}>
              <option value="sale">For sale</option><option value="rent">For rent</option><option value="lease">For lease</option>
            </select>
          </Field>
          <Field label="Price (₦)"><input name="priceNumeric" type="number" min="1" required defaultValue={listing?.priceNumeric} className={inputClass} /></Field>
          <Field label="Price cadence"><input name="priceCadence" placeholder="e.g. per annum" defaultValue={listing?.priceCadence} className={inputClass} /></Field>
        </div>
      </Card>

      <Card className="p-5 sm:p-6 space-y-4">
        <h3 className="text-sm font-extrabold text-slate-900">Location & specifications</h3>
        <div className="grid sm:grid-cols-3 gap-4">
          <Field label="Area"><input name="area" required defaultValue={listing?.area} className={inputClass} /></Field>
          <Field label="City"><input name="city" required defaultValue={listing?.city} className={inputClass} /></Field>
          <Field label="State"><input name="state" required defaultValue={listing?.state ?? 'Lagos'} className={inputClass} /></Field>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Field label="Size"><input name="landSize" placeholder="650 sqm" required defaultValue={listing?.landSize} className={inputClass} /></Field>
          <Field label="Title document"><input name="titleDocument" required defaultValue={listing?.titleDocument} className={inputClass} /></Field>
          <Field label="Bedrooms"><input name="bedrooms" type="number" min="0" defaultValue={listing?.bedrooms} className={inputClass} /></Field>
          <Field label="Bathrooms"><input name="bathrooms" type="number" min="0" defaultValue={listing?.bathrooms} className={inputClass} /></Field>
        </div>
        <Field label="Features (one per line)"><textarea name="features" rows={4} defaultValue={listing?.features.join('\n')} className={`${inputClass} h-auto py-3`} /></Field>
      </Card>

      <Card className="p-5 sm:p-6">
        <h3 className="text-sm font-extrabold text-slate-900">Photos</h3>
        <p className="mt-1 text-xs text-slate-500">Up to {MAX_PHOTOS} photos. The first photo is the cover image.</p>
        {(keep.length > 0 || previews.length > 0) && (
          <ul className="mt-4 flex flex-wrap gap-3">
            {listing?.photoUrls.map((url, index) => keep.includes(index) && (
              <li key={url} className="relative">
                <img src={url} alt="" className="w-24 h-20 rounded-xl object-cover" />
                <button type="button" onClick={() => setKeep((current) => current.filter((item) => item !== index))} className="absolute -top-2 -right-2 grid place-items-center w-6 h-6 rounded-full bg-white shadow border border-slate-200 text-slate-600 hover:text-rose-700" aria-label="Remove photo"><X className="w-3.5 h-3.5" /></button>
              </li>
            ))}
            {previews.map((url, index) => (
              <li key={url} className="relative">
                <img src={url} alt="" className="w-24 h-20 rounded-xl object-cover ring-2 ring-[#1E40AF]/40" />
                <button type="button" onClick={() => setFiles((current) => current.filter((_, i) => i !== index))} className="absolute -top-2 -right-2 grid place-items-center w-6 h-6 rounded-full bg-white shadow border border-slate-200 text-slate-600 hover:text-rose-700" aria-label="Remove new photo"><X className="w-3.5 h-3.5" /></button>
              </li>
            ))}
          </ul>
        )}
        {roomForPhotos - files.length > 0 && (
          <label className="mt-4 min-h-28 border border-dashed border-[#C9CEE0] rounded-2xl flex flex-col items-center justify-center cursor-pointer hover:border-[#1E40AF] bg-[#F7F8FC]">
            <Upload className="w-5 h-5 text-[#1E40AF]" />
            <span className="mt-2 text-sm font-bold">Select photos</span>
            <span className="text-xs text-slate-500">JPG, PNG, WebP or AVIF · 8 MB each</span>
            <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple className="sr-only" onChange={(event) => {
              const chosen = Array.from(event.target.files ?? []);
              setFiles((current) => [...current, ...chosen].slice(0, roomForPhotos));
              event.target.value = '';
            }} />
          </label>
        )}
      </Card>

      {!editing && (
        <Card className="p-5 sm:p-6 space-y-4">
          <h3 className="text-sm font-extrabold text-slate-900">Shown as listed by</h3>
          {isStaff && realtors.length > 0 && (
            <Field label="Assign to an approved realtor">
              <select value={ownerUserId} onChange={(event) => setOwnerUserId(event.target.value)} className={inputClass}>
                <option value="">Company-owned listing</option>
                {realtors.map((user) => <option key={user._id} value={user._id}>{user.name || user.email} {user.agencyName ? `— ${user.agencyName}` : ''}</option>)}
              </select>
            </Field>
          )}
          {realtor ? (
            <p className="text-sm text-slate-600">{[realtor.name, realtor.agencyName].filter(Boolean).join(', ')}. The phone number {realtor.phone} is seen only by the office, which handles buyer enquiries.</p>
          ) : (
            <div className="grid sm:grid-cols-3 gap-4">
              <Field label="Representative name"><input name="attributionName" defaultValue={me.name ?? ''} className={inputClass} /></Field>
              <Field label="Company"><input name="attributionCompany" defaultValue={me.agencyName ?? 'Naeleseneh Properties Limited'} className={inputClass} /></Field>
              <Field label="Contact phone (office only)"><input name="attributionPhone" defaultValue={me.phone ?? ''} className={inputClass} /></Field>
            </div>
          )}
          <div className="border-t border-slate-100 pt-4 space-y-3">
            {isStaff && (
              <label className="flex items-start gap-3 text-sm">
                <input name="publishNow" type="checkbox" defaultChecked className="mt-1 accent-[#1E40AF]" />
                <span><strong>Publish immediately</strong><span className="block text-slate-500">Otherwise the property waits in the review queue.</span></span>
              </label>
            )}
            <label className="flex items-start gap-3 text-sm">
              <input name="termsAccepted" required type="checkbox" className="mt-1 accent-[#1E40AF]" />
              <span>I confirm that I am authorised to market this property and the supplied details are accurate.</span>
            </label>
          </div>
        </Card>
      )}

      {notice}
      <div className="flex flex-wrap gap-3">
        <button disabled={pending} className="h-12 px-6 rounded-xl bg-[#1E40AF] text-white text-sm font-extrabold hover:bg-[#17358F] disabled:opacity-60 inline-flex items-center gap-2">
          {!editing && <Plus className="w-4 h-4" />}
          {pending ? (files.length ? 'Uploading…' : 'Saving…') : editing ? 'Save changes' : isStaff ? 'Create listing' : 'Publish property'}
        </button>
        {onCancel && <button type="button" onClick={onCancel} className="h-12 px-5 rounded-xl border border-[#DCDFEA] bg-white text-sm font-bold text-slate-700">Cancel</button>}
      </div>
    </form>
  );
}
