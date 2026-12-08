import React from 'react';
import { MessageCircle } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { trackAnalyticsEvent } from '../lib/analytics';
import { buildWhatsAppMessage, buildWhatsAppUrl, type WhatsAppEnquiryDetails, type WhatsAppIntent } from '../lib/whatsapp';
import type { PropertyListing } from '../types/realEstate';

export function WhatsAppEnquiryLink({ listing, intent = listing ? 'property' : 'general', details, sourcePage, phoneNumber, className = '', children }: {
  listing?: PropertyListing;
  intent?: WhatsAppIntent;
  details?: WhatsAppEnquiryDetails;
  sourcePage?: string;
  phoneNumber?: string;
  className?: string;
  children?: React.ReactNode;
}) {
  const { siteConfig } = useAppState();
  if (typeof window === 'undefined') return null;
  const message = buildWhatsAppMessage({ companyName: siteConfig.company.legalName, origin: window.location.origin, intent, listing, details });
  const numbers = phoneNumber ? [phoneNumber] : siteConfig.contact.phoneNumbers.map((phone) => phone.whatsappNumber);
  const href = numbers.map((number) => buildWhatsAppUrl(number, message)).find(Boolean);
  if (!href) return null;
  return <a href={href} target="_blank" rel="noopener noreferrer"
    onClick={() => trackAnalyticsEvent('whatsapp_click', { sourcePage: sourcePage ?? window.location.pathname, propertyRef: listing?.referenceCode, propertyTitle: listing?.title })}
    className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#15803D] px-4 py-3 text-sm font-bold text-white hover:bg-[#166534] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] ${className}`}>
    <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
    {children ?? (intent === 'listing' ? 'List a property on WhatsApp' : 'Enquire on WhatsApp')}
  </a>;
}
