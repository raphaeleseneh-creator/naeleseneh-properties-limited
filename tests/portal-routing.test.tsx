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
