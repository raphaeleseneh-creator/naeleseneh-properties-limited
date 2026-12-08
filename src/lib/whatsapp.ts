import type { PropertyListing } from '../types/realEstate';
import { formatCategoryLabel, formatTransactionLabel } from '../utils/propertyFilters';

export type WhatsAppIntent = 'general' | 'property' | 'inspection' | 'listing';
export interface WhatsAppEnquiryDetails {
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  agencyName?: string | null;
  message?: string;
  preferredWindow?: string;
  propertyRef?: string;
  propertyTitle?: string;
}

export function buildWhatsAppMessage({ companyName, origin, intent = 'general', listing, details = {} }: {
  companyName: string;
  origin: string;
  intent?: WhatsAppIntent;
  listing?: PropertyListing;
  details?: WhatsAppEnquiryDetails;
}): string {
  const introductions: Record<WhatsAppIntent, string> = {
    general: 'I would like to make a property enquiry.',
    property: 'I am interested in this property. Please confirm its availability and the next steps.',
    inspection: 'I would like to arrange an inspection of this property.',
    listing: 'I want to list properties on your website. Please share how to get listing access, the subscription options and the monthly posting limits.',
  };
  const lines = [`Hello ${companyName},`, '', introductions[intent]];
  const add = (label: string, value: string | number | null | undefined) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') lines.push(`${label}: ${String(value).trim()}`);
  };

  // Only include public listing information. Realtor phone numbers stay private,
  // and the destination is always one of the company's configured numbers.
  if (listing && intent !== 'listing') {
    lines.push('', '*Property details*');
    add('Property', listing.title);
    add('Reference', listing.referenceCode);
    add('Property link', new URL(`/properties/${encodeURIComponent(listing.slug || listing.id)}`, origin).href);
    add('Transaction', formatTransactionLabel(listing.transactionType));
    add('Category', formatCategoryLabel(listing.category));
    add('Price', [listing.priceDisplay, listing.priceCadence].filter(Boolean).join(' '));
    add('Availability', listing.availability);
    add('Location', [listing.location.area, listing.location.city, listing.location.state].filter(Boolean).join(', '));
    add('Address details', listing.location.addressNote);
    add('Size', listing.specifications.landSize);
    add('Title / documentation', listing.specifications.titleDocument);
    add('Bedrooms', listing.specifications.bedrooms);
    add('Bathrooms', listing.specifications.bathrooms);
    add('Parking spaces', listing.specifications.parkingSpaces);
    add('Zoning', listing.specifications.zoning);
    add('Year built', listing.specifications.yearBuilt);
    add('Listed by', listing.attribution?.name);
    add('Agency', listing.attribution?.company);
    if (listing.features.length) lines.push('', '*Features*', ...listing.features.map((feature) => `• ${feature}`));
    if (listing.description.trim()) lines.push('', '*Description*', listing.description.trim());
    add('Video tour', listing.videoUrl);
  } else if (intent !== 'listing') {
    add('Property', details.propertyTitle);
    add('Reference', details.propertyRef);
  }

  lines.push('');
  add('My name', details.name);
  add('My agency / company', details.agencyName);
  add('My email', details.email);
  add('My phone', details.phone);
  if (intent === 'inspection') add('Preferred inspection time', details.preferredWindow);
  if (details.message?.trim()) lines.push('', '*My message*', details.message.trim());
  if (intent === 'listing') add('Website', new URL('/', origin).href);
  return lines.join('\n').trim();
}

export function buildWhatsAppUrl(phoneNumber: string, message: string): string | null {
  const digits = phoneNumber.replace(/\D/g, '');
  if (!/^[1-9]\d{6,14}$/.test(digits)) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
