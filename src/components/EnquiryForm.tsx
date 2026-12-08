import React, { useEffect, useId, useState } from 'react';
import { CheckCircle2, Mail } from 'lucide-react';
import { useMutation } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { useAppState } from '../context/AppStateContext';
import { readableError } from '../lib/errors';
import { trackAnalyticsEvent } from '../lib/analytics';
import { validateContactForm, type ValidationErrors } from '../utils/propertyFilters';
import { WhatsAppEnquiryLink } from './WhatsAppEnquiryLink';
import type { PropertyListing } from '../types/realEstate';

export type EnquiryFormMode = 'General Enquiry' | 'Property Enquiry' | 'Inspection Request';

interface EnquiryFormProps {
  mode: EnquiryFormMode;
  propertyRef?: string;
  propertyTitle?: string;
  listing?: PropertyListing;
  sourcePage?: string;
  onModeChange?: (mode: EnquiryFormMode) => void;
}

export const EnquiryForm: React.FC<EnquiryFormProps> = ({
  mode,
  propertyRef = '',
  propertyTitle = '',
  listing,
  sourcePage = 'contact',
  onModeChange,
}) => {
  const { siteConfig } = useAppState();
  const submitEnquiry = useMutation(api.enquiries.submit);
  const [website, setWebsite] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const baseId = useId();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [preferredWindow, setPreferredWindow] = useState('Weekday morning (9:00 AM – 12:00 PM)');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<ValidationErrors>({});
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  useEffect(() => {
    setSubmittedRef(null);
  }, [mode, propertyRef]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationErrors = validateContactForm({ name, email, phone, message });
    setErrors(validationErrors);
    setSendError(null);
    // Take the visitor straight to the first thing that needs fixing.
    const firstInvalid = (['name', 'phone', 'email', 'message'] as const).find((field) => validationErrors[field]);
    if (firstInvalid) document.getElementById(`${baseId}-${firstInvalid}`)?.focus();
    if (Object.keys(validationErrors).length > 0 || sending) {
      return;
    }

    setSending(true);
    try {
      const created = await submitEnquiry({
        type: mode,
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        propertyRef: propertyRef.trim() || undefined,
        propertyTitle: propertyTitle.trim() || undefined,
        preferredWindow: mode === 'Inspection Request' ? preferredWindow : undefined,
        message: message.trim(),
        sourcePage,
        website: website || undefined,
      });
      trackAnalyticsEvent(mode === 'Inspection Request' ? 'inspection_request' : 'property_enquiry', {
        propertyRef,
        propertyTitle,
        sourcePage,
      });
      setSubmittedRef(created.reference);
      setName('');
      setEmail('');
      setPhone('');
      setMessage('');
      setErrors({});
    } catch (error) {
      setSendError(readableError(error));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="border border-slate-200 bg-white rounded-2xl p-6 sm:p-8">
      {onModeChange && (
        <div
          className="inline-flex flex-wrap gap-1 p-1 bg-slate-100 rounded-xl mb-6"
          role="group"
          aria-label="Enquiry type"
        >
          {(['Property Enquiry', 'Inspection Request'] as EnquiryFormMode[]).map((tab) => {
            const active = mode === tab;
            return (
              <button
                key={tab}
                type="button"
                aria-pressed={active}
                onClick={() => onModeChange(tab)}
                className={`min-h-11 px-3.5 py-2 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#1E40AF] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab}
              </button>
            );
          })}
        </div>
      )}

      <div className="mb-5 flex items-start gap-2.5 rounded-xl bg-[#EFF6FF] border border-blue-200/70 p-3.5 text-xs sm:text-sm text-slate-700">
        <Mail className="w-4 h-4 text-[#1E40AF] shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <p className="font-semibold text-slate-900">Send us your enquiry</p>
          <p className="mt-0.5 text-slate-600">
            Our team receives your message immediately and will contact you by phone or email.
            {siteConfig.contact.emailDisplay && ` You can also write to ${siteConfig.contact.emailDisplay}.`}
          </p>
        </div>
      </div>

      {mode === 'Inspection Request' && (
        <p className="mb-5 text-sm text-slate-700 leading-relaxed">
          Choose the time that suits you. We will contact you to confirm the inspection date and time.
        </p>
      )}

      {propertyRef && (
        <div className="mb-5 pb-4 border-b border-slate-100 text-sm text-slate-700">
          <span className="text-slate-500">Property Reference: </span>
          <span className="font-mono font-semibold text-[#1E40AF] tabular-nums">{propertyRef}</span>
          {propertyTitle && <span className="text-slate-700"> — {propertyTitle}</span>}
        </div>
      )}

      {submittedRef ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 text-slate-800"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h4 className="text-base font-bold text-slate-900">
                {mode === 'Inspection Request'
                  ? 'Inspection request received'
                  : 'Enquiry received'}
              </h4>
              <p className="mt-1 text-sm text-slate-700">
                Thank you. A member of our team will contact you shortly. Your reference is{' '}
                <span className="font-mono font-semibold">{submittedRef}</span>.
              </p>
              <button
                type="button"
                onClick={() => setSubmittedRef(null)}
                className="mt-4 inline-flex min-h-11 items-center px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-800 hover:border-[#1E40AF] hover:text-[#1E40AF] transition-colors"
              >
                Send another enquiry
              </button>
            </div>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <div aria-hidden="true" className="absolute -left-[9999px] w-px h-px overflow-hidden">
            <label>
              Leave this field empty
              <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor={`${baseId}-name`}
                className="block text-sm font-semibold text-slate-800 mb-1.5"
              >
                Full Name <span className="text-[#1E40AF]">*</span>
              </label>
              <input
                id={`${baseId}-name`}
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Ada Okafor"
                aria-invalid={Boolean(errors.name)}
                aria-describedby={errors.name ? `${baseId}-name-err` : undefined}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1E40AF] focus:outline-none"
              />
              {errors.name && (
                <p id={`${baseId}-name-err`} className="mt-1 text-xs font-medium text-red-700">
                  {errors.name}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor={`${baseId}-phone`}
                className="block text-sm font-semibold text-slate-800 mb-1.5"
              >
                Phone Number <span className="text-[#1E40AF]">*</span>
              </label>
              <input
                id={`${baseId}-phone`}
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. +234 800 000 0000"
                aria-invalid={Boolean(errors.phone)}
                aria-describedby={errors.phone ? `${baseId}-phone-err` : undefined}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1E40AF] focus:outline-none"
              />
              {errors.phone && (
                <p id={`${baseId}-phone-err`} className="mt-1 text-xs font-medium text-red-700">
                  {errors.phone}
                </p>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor={`${baseId}-email`}
              className="block text-sm font-semibold text-slate-800 mb-1.5"
            >
              Email Address <span className="text-[#1E40AF]">*</span>
            </label>
            <input
              id={`${baseId}-email`}
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? `${baseId}-email-err` : undefined}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1E40AF] focus:outline-none"
            />
            {errors.email && (
              <p id={`${baseId}-email-err`} className="mt-1 text-xs font-medium text-red-700">
                {errors.email}
              </p>
            )}
          </div>

          {mode === 'Inspection Request' && (
            <div>
              <label
                htmlFor={`${baseId}-window`}
                className="block text-sm font-semibold text-slate-800 mb-1.5"
              >
                Preferred Inspection Timeframe
              </label>
              <select
                id={`${baseId}-window`}
                value={preferredWindow}
                onChange={(e) => setPreferredWindow(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:border-[#1E40AF] focus:outline-none"
              >
                <option value="Weekday morning (9:00 AM – 12:00 PM)">
                  Weekday morning (9:00 AM – 12:00 PM)
                </option>
                <option value="Weekday afternoon (12:00 PM – 4:00 PM)">
                  Weekday afternoon (12:00 PM – 4:00 PM)
                </option>
                <option value="Saturday appointment (By prior confirmation)">
                  Saturday appointment (By prior confirmation)
                </option>
              </select>
            </div>
          )}

          <div>
            <label
              htmlFor={`${baseId}-message`}
              className="block text-sm font-semibold text-slate-800 mb-1.5"
            >
              {mode === 'Inspection Request' ? 'Inspection Notes' : 'Enquiry Details'}{' '}
              <span className="text-[#1E40AF]">*</span>
            </label>
            <textarea
              id={`${baseId}-message`}
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={
                mode === 'Inspection Request'
                  ? 'Share any questions or preferred dates for our team to follow up...'
                  : 'Tell us what property type, location, or terms you are looking for...'
              }
              aria-invalid={Boolean(errors.message)}
              aria-describedby={errors.message ? `${baseId}-msg-err` : undefined}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1E40AF] focus:outline-none resize-y"
            />
            {errors.message && (
              <p id={`${baseId}-msg-err`} className="mt-1 text-xs font-medium text-red-700">
                {errors.message}
              </p>
            )}
          </div>

          {sendError && (
            <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
              {sendError}
            </p>
          )}

          <button
            type="submit"
            disabled={sending}
            className="w-full sm:w-auto px-6 py-3 rounded-full bg-[#1E40AF] text-white text-sm font-semibold hover:bg-[#17358F] transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-wait"
          >
            {sending
              ? 'Sending…'
              : mode === 'Inspection Request'
                ? 'Send Inspection Request'
                : 'Send Enquiry'}
          </button>
        </form>
      )}

      <div className="mt-6 border-t border-slate-200 pt-5">
        <h3 className="font-bold text-slate-900">Prefer WhatsApp?</h3>
        <p className="mt-1 mb-3 text-sm text-slate-600">{listing ? 'The property link and details are added for you.' : 'Chat directly with our office.'} No form needed: check the message, then tap Send.</p>
        <WhatsAppEnquiryLink listing={listing} intent={mode === 'Inspection Request' ? 'inspection' : listing || propertyRef ? 'property' : 'general'}
          details={{ name, email, phone, message, preferredWindow, propertyRef, propertyTitle }} sourcePage={sourcePage} className="w-full">
          {mode === 'Inspection Request' ? 'Request inspection on WhatsApp' : 'Enquire on WhatsApp'}
        </WhatsAppEnquiryLink>
      </div>
    </div>
  );
};
