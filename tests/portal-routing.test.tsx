// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { getFunctionName } from 'convex/server';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { StaffPage } from '../src/pages/StaffPage';

const state = vi.hoisted(() => ({
  auth: { isAuthenticated: false, isLoading: false },
  me: undefined as any,
  navigate: vi.fn(),
  query: vi.fn(),
  mutation: vi.fn(async () => ({ claimed: false })),
  signOut: vi.fn(),
  data: {} as Record<string, unknown>,
}));
vi.mock('convex/react', () => ({
  useConvexAuth: () => state.auth,
  useQuery: (ref: any, args: any) => {
    const name = getFunctionName(ref);
    state.query(name, args);
    if (args === 'skip') return undefined;
    return name === 'roles:me' ? state.me : state.data[name] ?? [];
  },
  useMutation: () => state.mutation,
}));
vi.mock('@convex-dev/auth/react', () => ({ useAuthActions: () => ({ signOut: state.signOut }) }));
vi.mock('../src/components/AuthScreen', () => ({ AuthScreen: () => <div>Sign-in form</div> }));
vi.mock('../src/pages/portal/rent/RentWorkspace', () => ({ default: () => <div>Rent workspace screen</div> }));
vi.mock('../src/components/BrandLogo', () => ({ BrandLogo: () => <div>Company logo</div> }));
vi.mock('../src/context/AppStateContext', () => ({
  useAppState: () => ({ pathname: '/account', navigate: state.navigate, siteConfig: { company: { legalName: 'Naeleseneh Properties' }, contact: { phoneNumbers: [] } } }),
}));

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks();
  state.auth = { isAuthenticated: false, isLoading: false };
  state.me = undefined;
  state.data = {};
  window.location.hash = '';
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});
const render = () => act(async () => root.render(<StaffPage />));
const owner = { _id: 'owner', email: 'owner@example.com', name: 'Owner', role: 'staff', approvalStatus: 'approved', isDeveloper: true, emailVerified: true, hasPassword: false };

test('signed-out visitors see sign-in without an account query', async () => {
  await render();
  expect(container.textContent).toContain('Sign-in form');
  expect(state.query).toHaveBeenCalledWith('roles:me', 'skip');
});

test('session restoration and profile loading do not flash the sign-in form', async () => {
  state.auth.isLoading = true;
  await render();
  expect(container.textContent).toContain('Opening your account');
  expect(container.textContent).not.toContain('Sign-in form');
  state.auth = { isAuthenticated: true, isLoading: false };
  await render();
  expect(container.textContent).not.toContain('Sign-in form');
  state.me = owner;
  await render();
  expect(container.textContent).toContain('Administration workspace');
});

test('verified admin goes directly to the dashboard even before entering a phone number', async () => {
  state.auth.isAuthenticated = true;
  state.me = owner;
  await render();
  expect(container.textContent).toContain('Staff & realtor access');
  expect(container.textContent).toContain('Complete your profile');
  expect(state.navigate).toHaveBeenCalledWith('/staff', { replace: true, scrollTop: false });
  expect(state.query).toHaveBeenCalledWith('roles:listUsers', 'skip');
});

test('a buyer stays in the basic account screen', async () => {
  state.auth.isAuthenticated = true;
  state.me = { ...owner, role: 'none', approvalStatus: 'pending', isDeveloper: false };
  await render();
  expect(container.textContent).toContain('Your account');
  expect(container.textContent).not.toContain('Administration workspace');
  expect(state.navigate).not.toHaveBeenCalled();
});

test('realtors must supply their agency and contact details before publishing', async () => {
  state.auth.isAuthenticated = true;
  state.me = { ...owner, role: 'realtor', isDeveloper: false };
  await render();
  expect(container.textContent).toContain('Complete your profile');
  expect(container.textContent).not.toContain('Administration workspace');
});

test('an unavailable profile after successful login is not shown as signed out', async () => {
  state.auth.isAuthenticated = true;
  state.me = null;
  await render();
  expect(container.textContent).toContain('We could not load your account');
  expect(container.textContent).not.toContain('Sign-in form');
});

test('staff see new website enquiries and can open them from the header', async () => {
  state.auth.isAuthenticated = true;
  state.me = { ...owner, phone: '08000000000' };
  state.data['enquiries:list'] = [{
    _id: 'e1', _creationTime: Date.now(), reference: 'ENQ-ABC123', type: 'Inspection Request', name: 'Tunde Buyer',
    email: 'tunde@example.com', phone: '08035551212', message: 'Can I inspect on Saturday?', propertyRef: 'NPL-1',
    preferredWindow: 'Saturday appointment', status: 'new', updatedAt: Date.now(),
  }];
  window.matchMedia = ((query: string) => ({ matches: true, media: query })) as any;
  await render();
  expect(container.textContent).toContain('New enquiries');
  expect(container.textContent).toContain('Tunde Buyer');
  const bell = container.querySelector('button[aria-label="1 new enquiries"]') as HTMLButtonElement;
  expect(bell).not.toBeNull();
  await act(async () => bell.click());
  expect(container.textContent).toContain('Can I inspect on Saturday?');
  expect(container.textContent).toContain('Preferred inspection time: Saturday appointment');
  expect(window.location.hash).toBe('#enquiries');
});

test('staff filter properties, inspect listing details and apply subscription limit presets', async () => {
  state.auth.isAuthenticated = true;
  state.me = { ...owner, phone: '08000000000' };
  state.data['listings:listForReview'] = [
    {
      _id: 'l1',
      _creationTime: Date.now(),
      updatedAt: Date.now(),
      title: 'Corner Plot in Lekki Phase 1',
      description: 'Dry fenced plot on a paved street.',
      transactionType: 'sale',
      category: 'land',
      area: 'Lekki Phase 1',
      city: 'Lekki',
      state: 'Lagos',
      priceNumeric: 120000000,
      priceDisplay: '₦120,000,000',
      landSize: '650 sqm',
      titleDocument: 'Governor’s Consent',
      features: ['Perimeter fencing', 'Paved road'],
      photoUrls: [],
      moderationStatus: 'approved',
      availability: 'Available',
      featured: true,
      referenceCode: 'NPL-101',
      slug: 'corner-plot-lekki-phase-1',
      attributionName: 'Ada Realtor',
      attributionCompany: 'Ada Homes',
      attributionPhone: '08011112222',
    },
    {
      _id: 'l2',
      _creationTime: Date.now(),
      updatedAt: Date.now(),
      title: 'Pending Duplex in Ikoyi',
      description: 'Five bedroom detached home.',
      transactionType: 'sale',
      category: 'residential',
      area: 'Old Ikoyi',
      city: 'Ikoyi',
      state: 'Lagos',
      priceNumeric: 450000000,
      priceDisplay: '₦450,000,000',
      landSize: '500 sqm',
      titleDocument: 'C of O',
      bedrooms: 5,
      bathrooms: 5,
      features: [],
      photoUrls: [],
      moderationStatus: 'pending_review',
      availability: 'Available',
      featured: false,
    },
  ];
  state.data['roles:listUsers'] = [
    {
      _id: 'u-ada',
      email: 'ada@example.com',
      name: 'Ada Realtor',
      phone: '08011112222',
      agencyName: 'Ada Homes',
      role: 'realtor',
      approvalStatus: 'approved',
      isDeveloper: false,
      postsThisMonth: 4,
      monthlyPostLimit: 20,
    },
  ];
  window.matchMedia = ((query: string) => ({ matches: true, media: query })) as any;

  await render();

  // Navigate to Properties from the overview KPI card
  const liveCard = Array.from(container.querySelectorAll('button')).find((btn) => btn.textContent?.includes('Live properties'))!;
  await act(async () => liveCard.click());
  expect(window.location.hash).toBe('#properties');
  expect(container.textContent).toContain('Corner Plot in Lekki Phase 1');
  expect(container.textContent).toContain('Governor’s Consent');

  // Quick filter chip narrows to listings awaiting review
  const reviewChip = Array.from(container.querySelectorAll<HTMLButtonElement>('aside button')).find((btn) => btn.textContent === 'Review')!;
  await act(async () => reviewChip.click());
  expect(container.textContent).toContain('Pending Duplex in Ikoyi');

  // Switch to Staff & realtor access and apply the 50/month subscription preset
  const accessNav = Array.from(container.querySelectorAll<HTMLButtonElement>('aside[aria-label="Dashboard"] button')).find((btn) =>
    btn.textContent?.includes('Staff & realtor access'),
  )!;
  await act(async () => accessNav.click());
  expect(window.location.hash).toBe('#people');
  expect(container.textContent).toContain('Ada Homes');

  const preset50 = container.querySelector('button[title="Set 50 listings/month plan"]') as HTMLButtonElement;
  expect(preset50).not.toBeNull();
  await act(async () => preset50.click());
  expect(state.mutation).toHaveBeenCalledWith({ userId: 'u-ada', limit: 50 });
});

test('mobile viewport renders bottom quick navigation and master-detail back flow', async () => {
  state.auth.isAuthenticated = true;
  state.me = { ...owner, phone: '08000000000' };
  state.data['listings:listForReview'] = [
    {
      _id: 'l1',
      _creationTime: Date.now(),
      updatedAt: Date.now(),
      title: 'Waterfront Apartment in Victoria Island',
      description: 'Three bedroom luxury apartment.',
      transactionType: 'rent',
      category: 'residential',
      area: 'Victoria Island',
      city: 'Lagos',
      state: 'Lagos',
      priceNumeric: 18000000,
      priceDisplay: '₦18,000,000',
      priceCadence: 'per annum',
      landSize: '210 sqm',
      titleDocument: 'C of O',
      features: [],
      photoUrls: [],
      moderationStatus: 'approved',
      availability: 'Available',
      featured: false,
      referenceCode: 'NPL-202',
    },
  ];
  window.matchMedia = ((query: string) => ({ matches: false, media: query })) as any;

  await render();

  const quickNav = container.querySelector('nav[aria-label="Quick navigation"]')!;
  expect(quickNav).not.toBeNull();
  const listingsTab = Array.from(quickNav.querySelectorAll('button')).find((btn) => btn.textContent?.includes('Listings'))!;
  await act(async () => listingsTab.click());
  expect(window.location.hash).toBe('#properties');

  // On mobile, no property is auto-selected until tapped
  const itemBtn = Array.from(container.querySelectorAll<HTMLButtonElement>('aside button')).find((btn) =>
    btn.textContent?.includes('Waterfront Apartment in Victoria Island'),
  )!;
  await act(async () => itemBtn.click());
  expect(container.textContent).toContain('Three bedroom luxury apartment.');

  const backBtn = Array.from(container.querySelectorAll('button')).find((btn) => btn.textContent?.includes('All properties'))!;
  await act(async () => backBtn.click());
  const listPane = container.querySelectorAll('aside')[1];
  expect(listPane?.className).not.toContain('hidden');
});

test('staff open Rent Management from the dashboard navigation', async () => {
  state.auth.isAuthenticated = true;
  state.me = { ...owner, phone: '08000000000' };
  window.matchMedia = ((query: string) => ({ matches: true, media: query })) as any;
  await render();
  const nav = Array.from(container.querySelectorAll<HTMLButtonElement>('aside[aria-label="Dashboard"] button')).find((btn) =>
    btn.textContent?.includes('Rent Management'),
  );
  expect(nav).toBeDefined();
  expect(container.textContent).not.toContain('Rent workspace screen');
  await act(async () => nav!.click());
  expect(window.location.hash).toBe('#rent');
  expect(container.textContent).toContain('Rent workspace screen');
  expect(container.textContent).toContain('Landlords, tenancies, payments and reminders');
});

test('realtors never see Rent Management, even by typing its address', async () => {
  state.auth.isAuthenticated = true;
  state.me = { ...owner, role: 'realtor', isDeveloper: false, phone: '08000000000', agencyName: 'Ada Homes' };
  window.matchMedia = ((query: string) => ({ matches: true, media: query })) as any;
  window.location.hash = '#rent';
  await render();
  expect(container.textContent).toContain('Realtor workspace');
  expect(container.textContent).not.toContain('Rent Management');
  expect(container.textContent).not.toContain('Rent workspace screen');
});
