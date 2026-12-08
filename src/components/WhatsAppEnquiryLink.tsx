import React, { useEffect, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { trackAnalyticsEvent } from '../lib/analytics';
import { buildWhatsAppMessage, buildWhatsAppUrl, type WhatsAppEnquiryDetails, type WhatsAppIntent } from '../lib/whatsapp';
import type { PropertyListing } from '../types/realEstate';

const variants = {
  button: 'min-h-11 gap-2 rounded-xl px-4 py-3 text-sm font-bold',
  // Round shortcut that stays in the corner of the screen.
  floating: 'fixed right-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-30 h-14 w-14 rounded-full shadow-lg',
};

export function WhatsAppEnquiryLink({ listing, intent = listing ? 'property' : 'general', details, sourcePage, phoneNumber, variant = 'button', className = '', children }: {
  listing?: PropertyListing;
  intent?: WhatsAppIntent;
  details?: WhatsAppEnquiryDetails;
  sourcePage?: string;
  phoneNumber?: string;
  variant?: keyof typeof variants;
  className?: string;
  children?: React.ReactNode;
}) {
  const { siteConfig } = useAppState();
  const floating = variant === 'floating';
  // The corner shortcut waits for a scroll, so it never covers the first screen's search or buttons.
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    if (!floating) return;
    const update = () => setScrolled(window.scrollY > 400);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [floating]);
  if (typeof window === 'undefined' || (floating && !scrolled)) return null;
  const message = buildWhatsAppMessage({ companyName: siteConfig.company.legalName, origin: window.location.origin, intent, listing, details });
  const numbers = phoneNumber ? [phoneNumber] : siteConfig.contact.phoneNumbers.map((phone) => phone.whatsappNumber);
  const href = numbers.map((number) => buildWhatsAppUrl(number, message)).find(Boolean);
  if (!href) return null;
  return <a href={href} target="_blank" rel="noopener noreferrer"
    aria-label={floating ? 'Chat with our office on WhatsApp' : undefined}
    onClick={() => trackAnalyticsEvent('whatsapp_click', { sourcePage: sourcePage ?? window.location.pathname, propertyRef: listing?.referenceCode, propertyTitle: listing?.title })}
    className={`inline-flex items-center justify-center bg-[#15803D] text-white hover:bg-[#166534] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] ${variants[variant]} ${className}`}>
    <MessageCircle className={`${floating ? 'h-6 w-6' : 'h-4 w-4'} shrink-0`} aria-hidden="true" />
    {floating ? null : children ?? (intent === 'listing' ? 'List a property on WhatsApp' : 'Enquire on WhatsApp')}
  </a>;
}
