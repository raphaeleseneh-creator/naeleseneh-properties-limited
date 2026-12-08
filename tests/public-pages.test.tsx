// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { PropertyDetailPage } from '../src/pages/PropertyDetailPage';
import { EnquiryForm } from '../src/components/EnquiryForm';

const state = vi.hoisted(() => ({ listingsLoading: false, submit: vi.fn() }));
vi.mock('convex/react', () => ({ useMutation: () => state.submit }));
vi.mock('../src/context/AppStateContext', () => ({
  useAppState: () => ({
    listings: [], listingsLoading: state.listingsLoading, navigate: vi.fn(), setPageMeta: vi.fn(),
    siteConfig: {
      company: { legalName: 'Naeleseneh Properties Limited' },
      contact: { phoneNumbers: [{ whatsappNumber: '2348033443794' }], emailDisplay: 'office@example.com' },
    },
  }),
}));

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

test('a shared property link shows a loading state, not "no longer listed", while listings load', async () => {
  state.listingsLoading = true;
  await act(async () => root.render(<PropertyDetailPage slug="lekki-house" />));
  expect(container.textContent).toContain('Loading page');
  expect(container.textContent).not.toContain('no longer listed');

  state.listingsLoading = false;
  await act(async () => root.render(<PropertyDetailPage slug="lekki-house" />));
  expect(container.textContent).toContain('This property is no longer listed');
});

test('submitting an empty enquiry moves the cursor to the first field to fix', async () => {
  await act(async () => root.render(<EnquiryForm mode="General Enquiry" />));
  await act(async () => container.querySelector<HTMLButtonElement>('button[type="submit"]')!.click());
  const focused = document.activeElement as HTMLInputElement;
  expect(focused.autocomplete).toBe('name');
  expect(focused.getAttribute('aria-invalid')).toBe('true');
  expect(state.submit).not.toHaveBeenCalled();
});
