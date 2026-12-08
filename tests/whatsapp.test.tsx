// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { buildWhatsAppMessage, buildWhatsAppUrl } from '../src/lib/whatsapp';
import { WhatsAppEnquiryLink } from '../src/components/WhatsAppEnquiryLink';
import { EnquiryForm } from '../src/components/EnquiryForm';
import { PropertyCard } from '../src/components/PropertyCard';
import type { PropertyListing } from '../src/types/realEstate';

const mocks = vi.hoisted(() => ({ submit: vi.fn(), navigate: vi.fn() }));
vi.mock('convex/react', () => ({ useMutation: () => mocks.submit }));
vi.mock('../src/context/AppStateContext', () => ({
  useAppState: () => ({ navigate: mocks.navigate, siteConfig: {
    company: { legalName: 'Naeleseneh Properties Limited' },
    contact: { phoneNumbers: [{ whatsappNumber: '2348033443794' }], emailDisplay: 'office@example.com' },
  } }),
}));

const listing: PropertyListing = {
  id: 'property-1', referenceCode: 'NPL-101', slug: 'lekki-house',
  title: 'Lekki house & garden', summary: 'A family home.', description: 'A bright home.\nNear the waterfront & shops.',
  transactionType: 'rent', category: 'residential',
  location: { area: 'Ikota', city: 'Lekki', state: 'Lagos', addressNote: 'Gated estate' },
  priceNumeric: 5000000, priceDisplay: '₦5,000,000', priceCadence: 'per annum', availability: 'Available',
  published: true, featured: false, isSample: false, updatedAt: '2026-12-08',
  specifications: { landSize: '500 sqm', titleDocument: 'C of O', bedrooms: 4, bathrooms: 5, parkingSpaces: 0, zoning: 'Residential', yearBuilt: '2024' },
  features: ['24-hour power', 'Pool & gym'], photos: [], videoUrl: 'https://example.com/tour',
  attribution: { name: 'Ada Realtor', company: 'Ada Homes', phone: '08099998888' },
};
const options = { companyName: 'Naeleseneh Properties', origin: 'https://properties.example.com', intent: 'property' as const, listing };

test('property message includes the correct shareable link and every supplied public specification', () => {
  const text = buildWhatsAppMessage(options);
  for (const value of ['https://properties.example.com/properties/lekki-house', listing.title, listing.referenceCode, '₦5,000,000 per annum', 'Available', 'Ikota, Lekki, Lagos', 'Gated estate', '500 sqm', 'C of O', 'Bedrooms: 4', 'Bathrooms: 5', 'Parking spaces: 0', 'Zoning: Residential', 'Year built: 2024', '24-hour power', 'Pool & gym', listing.description, 'Ada Realtor', 'Ada Homes', 'https://example.com/tour']) {
    expect(text).toContain(value);
  }
  expect(text).not.toContain(listing.attribution!.phone);
});

test('WhatsApp URL round-trips naira, ampersands, plus signs and line breaks', () => {
  const message = buildWhatsAppMessage({ ...options, details: { message: 'Can we visit at 10:00? A+B & C #1', phone: '+234 801 234 5678' } });
  const url = new URL(buildWhatsAppUrl('+234 803 344 3794', message)!);
  expect(url.origin).toBe('https://wa.me');
  expect(url.pathname).toBe('/2348033443794');
  expect(url.searchParams.get('text')).toBe(message);
  expect(Array.from(url.searchParams.keys())).toEqual(['text']);
});

test('listing requests state the purpose and carry the realtor account details', () => {
  const text = buildWhatsAppMessage({ ...options, intent: 'listing', details: { name: 'Ada', email: 'ada@example.com', agencyName: 'Ada Homes', phone: '08011112222' } });
  expect(text).toContain('I want to list properties on your website');
  expect(text).toContain('monthly posting limits');
  expect(text).toContain('ada@example.com');
  expect(text).toContain('My agency / company: Ada Homes');
  expect(text).toContain('My phone: 08011112222');
  expect(text).not.toContain('Property link:');
});

test('inspection requests include the property and preferred appointment', () => {
  const text = buildWhatsAppMessage({ ...options, intent: 'inspection', details: { preferredWindow: 'Saturday morning', message: 'Please arrange a viewing.' } });
  expect(text).toContain('arrange an inspection');
  expect(text).toContain('Preferred inspection time: Saturday morning');
  expect(text).toContain('Please arrange a viewing.');
  expect(text).toContain('/properties/lekki-house');
});

test('missing optional specifications are omitted, and malformed destinations are not linked', () => {
  const text = buildWhatsAppMessage({ ...options, listing: { ...listing, specifications: { landSize: '600 sqm', titleDocument: 'Survey' } } });
  expect(text).not.toContain('Bedrooms:');
  expect(text).not.toContain('undefined');
  expect(buildWhatsAppUrl('', text)).toBeNull();
  expect(buildWhatsAppUrl('08033443794', text)).toBeNull();
});

test('the link uses the current website origin and encodes the property slug', () => {
  const text = buildWhatsAppMessage({ ...options, origin: 'https://new-domain.example/path?ignored=yes', listing: { ...listing, slug: 'house & garden' } });
  expect(text).toContain('https://new-domain.example/properties/house%20%26%20garden');
  expect(text).not.toContain('ignored');
});

let root: Root;
let container: HTMLDivElement;
beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

test.each([false, true])('property cards offer a ready-to-send office WhatsApp enquiry (featured=%s)', async (featuredLayout) => {
  await act(async () => root.render(<PropertyCard listing={listing} featuredLayout={featuredLayout} />));
  const link = container.querySelector<HTMLAnchorElement>('a[href^="https://wa.me/"]')!;
  expect(link).not.toBeNull();
  expect(new URL(link.href).pathname).toBe('/2348033443794');
  expect(new URL(link.href).searchParams.get('text')).toContain(listing.description);
  expect(link.target).toBe('_blank');
  expect(mocks.submit).not.toHaveBeenCalled();
});

test('empty enquiry forms can open WhatsApp without validation or submitting a dashboard enquiry', async () => {
  await act(async () => root.render(<EnquiryForm mode="Property Enquiry" listing={listing} propertyRef={listing.referenceCode} />));
  const link = container.querySelector<HTMLAnchorElement>('a[href^="https://wa.me/"]')!;
  expect(link.textContent).toContain('Enquire on WhatsApp');
  expect(new URL(link.href).searchParams.get('text')).toContain('/properties/lekki-house');
  expect(container.querySelectorAll('[aria-invalid="true"]')).toHaveLength(0);
  expect(mocks.submit).not.toHaveBeenCalled();
});

test('the listing-access button includes saved realtor details and uses the office number', async () => {
  await act(async () => root.render(<WhatsAppEnquiryLink intent="listing" details={{ name: 'Ada', email: 'ada@example.com', agencyName: 'Ada Homes' }} />));
  const link = container.querySelector<HTMLAnchorElement>('a')!;
  const message = new URL(link.href).searchParams.get('text')!;
  expect(message).toContain('I want to list properties');
  expect(message).toContain('My email: ada@example.com');
  expect(new URL(link.href).pathname).toBe('/2348033443794');
});
