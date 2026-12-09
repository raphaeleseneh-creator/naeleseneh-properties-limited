import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Building2,
  ExternalLink,
  LayoutGrid,
  LogOut,
  Menu,
  MessagesSquare,
  Plus,
  PlusCircle,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuthActions } from '@convex-dev/auth/react';
import { useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import { BrandLogo } from '../../components/BrandLogo';
import { ChangePasswordForm, ProfileForm } from './AccountForms';
import { EnquiriesView } from './EnquiriesView';
import { ListingForm } from './ListingForm';
import { OverviewView } from './OverviewView';
import { PeopleView } from './PeopleView';
import { PropertiesView } from './PropertiesView';
import { Avatar, Card, Pill, type Me, type PortalView } from './shared';

const RentWorkspace = lazy(() => import('./rent/RentWorkspace'));
const views: PortalView[] = ['overview', 'properties', 'enquiries', 'add', 'people', 'settings', 'rent'];

// Opening an address for a page the account may not use lands on the overview instead.
const staffOnlyViews: PortalView[] = ['enquiries', 'people', 'rent'];

function initialView(isStaff: boolean): PortalView {
  if (typeof window === 'undefined') return 'overview';
  const hash = window.location.hash.replace('#', '') as PortalView;
  return views.includes(hash) && (isStaff || !staffOnlyViews.includes(hash)) ? hash : 'overview';
}

interface NavItem {
  id: PortalView;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export function PortalWorkspace({ me }: { me: Me }) {
  const isStaff = me.role === 'staff';
  const { signOut } = useAuthActions();
  const [view, setViewState] = useState<PortalView>(() => initialView(isStaff));
  const [menuOpen, setMenuOpen] = useState(false);
  const [listingId, setListingId] = useState<string | null>(null);
  const [enquiryId, setEnquiryId] = useState<string | null>(null);
  const [enquiryRef, setEnquiryRef] = useState<string | null>(null);

  const staffListings = useQuery(api.listings.listForReview, isStaff ? {} : 'skip');
  const myListings = useQuery(api.listings.listMine, isStaff ? 'skip' : {});
  const enquiries = useQuery(api.enquiries.list, isStaff ? {} : 'skip');
  const users = useQuery(api.roles.listUsers, isStaff && (view === 'people' || view === 'add') ? {} : 'skip');
  const listings = isStaff ? staffListings : myListings;
  const newEnquiries = (enquiries ?? []).filter((item) => item.status === 'new').length;
  const pendingListings = isStaff ? (listings ?? []).filter((item) => item.moderationStatus === 'pending_review').length : 0;
  const approvedRealtors = (users ?? []).filter((user) => user.role === 'realtor' && user.approvalStatus === 'approved' && user.name && user.phone);

  const setView = useCallback((next: PortalView) => {
    setViewState(next);
    setMenuOpen(false);
    if (next !== 'enquiries') setEnquiryRef(null);
    try {
      window.history.replaceState(null, '', next === 'overview' ? window.location.pathname : `#${next}`);
    } catch {
      // The address bar is a convenience only.
    }
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [menuOpen]);

  const peopleLabel = me.isDeveloper ? 'Staff & realtor access' : 'Realtor access';
  const settingsLabel = me.hasPassword ? 'Profile & password' : 'Profile';

  const nav: NavItem[] = [
    { id: 'overview', label: 'Overview', shortLabel: 'Overview', icon: LayoutGrid },
    { id: 'properties', label: isStaff ? 'Properties' : 'My properties', shortLabel: 'Listings', icon: Building2, badge: pendingListings || undefined },
    ...(isStaff ? [{ id: 'enquiries' as const, label: 'Enquiries', shortLabel: 'Enquiries', icon: MessagesSquare, badge: newEnquiries || undefined }] : []),
    { id: 'add', label: 'Add property', shortLabel: 'Add new', icon: PlusCircle },
    ...(isStaff ? [{ id: 'people' as const, label: peopleLabel, shortLabel: 'Access', icon: Users }] : []),
    ...(isStaff ? [{ id: 'rent' as const, label: 'Rent Management', shortLabel: 'Rent', icon: Building2 }] : []),
  ];

  const mobileTabs: NavItem[] = isStaff
    ? nav.filter(item => item.id !== 'people')
    : [...nav, { id: 'settings', label: settingsLabel, shortLabel: 'Profile', icon: Settings }];

  const titles: Record<PortalView, string> = {
    rent: 'Rent Management',
    overview: 'Overview',
    properties: isStaff ? 'Properties' : 'My properties',
    enquiries: 'Enquiries',
    add: 'Add property',
    people: peopleLabel,
    settings: settingsLabel,
  };

  const subtitles: Record<PortalView, string> = {
    rent: 'Landlords, tenancies, payments and reminders',
    overview: isStaff ? 'Administration workspace' : 'Realtor workspace',
    properties: isStaff ? 'Review, feature and manage every listing' : 'Manage your published and pending listings',
    enquiries: 'Respond to buyer messages and inspection requests',
    add: isStaff ? 'Publish a new property or assign to a realtor' : 'Submit a property listing to the website',
    people: 'Control approved emails and monthly posting limits',
    settings: 'Manage your contact details and sign-in security',
  };

  const roleText = me.isDeveloper ? 'Developer administrator' : isStaff ? 'Staff member' : me.agencyName || 'Realtor';
  const splitView = view === 'properties' || view === 'enquiries';

  const renderSidebarItem = (item: NavItem) => {
    const Icon = item.icon;
    const active = view === item.id;
    const isAlert = item.id === 'enquiries';
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => setView(item.id)}
        aria-current={active ? 'page' : undefined}
        className={`group relative w-full flex flex-col xl:flex-row items-center gap-1 xl:gap-3 px-2 xl:px-3.5 py-2.5 xl:h-11 rounded-xl text-left transition-colors cursor-pointer ${
          active
            ? 'bg-[#1E40AF] text-white shadow-[0_6px_18px_rgba(29,78,216,0.38)] ring-1 ring-white/15'
            : 'text-slate-300 hover:bg-white/8 hover:text-white'
        }`}
      >
        {active && <span className="hidden xl:block absolute left-0 top-2.5 bottom-2.5 w-1 rounded-r-full bg-[#D6B265]" aria-hidden="true" />}
        <span className="relative shrink-0">
          <Icon className="w-5 h-5" />
          {item.badge ? (
            <span
              className={`xl:hidden absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-extrabold grid place-items-center ${
                isAlert ? 'bg-rose-600 text-white' : 'bg-[#D6B265] text-[#081730]'
              }`}
              aria-hidden="true"
            >
              {item.badge > 99 ? '99+' : item.badge}
            </span>
          ) : null}
        </span>
        <span className="hidden xl:block flex-1 text-sm font-bold truncate">{item.label}</span>
        <span className="xl:hidden text-[11px] font-semibold leading-tight text-center truncate max-w-full" aria-hidden="true">
          {item.shortLabel}
        </span>
        {item.badge ? (
          <span
            className={`hidden xl:grid min-w-[22px] h-5 px-1.5 rounded-full text-[11px] font-extrabold place-items-center ${
              isAlert
                ? 'bg-rose-600 text-white'
                : active
                  ? 'bg-white/20 text-white'
                  : 'bg-[#D6B265]/20 text-[#F3D999]'
            }`}
            aria-label={`${item.badge} ${isAlert ? 'new' : 'pending'}`}
          >
            {item.badge > 99 ? '99+' : item.badge}
          </span>
        ) : null}
      </button>
    );
  };

  return (
    <main className="min-h-screen lg:h-screen lg:overflow-hidden bg-slate-50 text-slate-950 flex flex-col lg:flex-row">
      {/* Desktop & Tablet Landscape Sidebar */}
      <aside
        aria-label="Dashboard"
        className="hidden lg:flex lg:w-[96px] xl:w-64 shrink-0 flex-col bg-[#081730] text-white border-r border-slate-800 relative isolate overflow-hidden"
      >
        <div
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(24rem_18rem_at_15%_0%,rgba(30,64,175,0.38),transparent_70%)]"
          aria-hidden="true"
        />

        <div className="px-3 xl:px-5 pt-5 pb-4 border-b border-white/10">
          <a
            href="/"
            title="View public website"
            className="flex items-center justify-center xl:justify-start gap-3 rounded-xl focus-visible:outline-white"
          >
            <span className="grid place-items-center w-11 h-11 rounded-xl bg-white/10 ring-1 ring-white/15 shrink-0 overflow-hidden">
              <img src="/favicon.png" alt="Naeleseneh Properties" className="w-7 h-7 object-contain" />
            </span>
            <span className="hidden xl:block min-w-0">
              <span className="block text-sm font-extrabold tracking-tight text-white truncate">NAELESENEH</span>
              <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-[#D6B265] truncate">
                {isStaff ? 'Admin Portal' : 'Realtor Portal'}
              </span>
            </span>
          </a>
        </div>

        <nav aria-label="Workspace sections" className="flex-1 px-2.5 xl:px-3.5 py-4 space-y-1.5 overflow-y-auto">
          <p className="hidden xl:block px-3 pb-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
            {isStaff ? 'Administration workspace' : 'Realtor workspace'}
          </p>
          {nav.map(renderSidebarItem)}
        </nav>

        <div className="px-2.5 xl:px-3.5 py-4 border-t border-white/10 space-y-1.5">
          {renderSidebarItem({ id: 'settings', label: settingsLabel, shortLabel: 'Profile', icon: Settings })}
          <a
            href="/"
            className="w-full flex flex-col xl:flex-row items-center gap-1 xl:gap-3 px-2 xl:px-3.5 py-2.5 xl:h-11 rounded-xl text-slate-300 hover:bg-white/8 hover:text-white transition-colors"
          >
            <ExternalLink className="w-5 h-5 shrink-0" />
            <span className="hidden xl:block text-sm font-bold">View website</span>
            <span className="xl:hidden text-[11px] font-semibold leading-tight">Website</span>
          </a>
          <button
            type="button"
            onClick={() => signOut()}
            className="w-full flex flex-col xl:flex-row items-center gap-1 xl:gap-3 px-2 xl:px-3.5 py-2.5 xl:h-11 rounded-xl text-slate-300 hover:bg-rose-500/15 hover:text-rose-200 transition-colors cursor-pointer"
          >
            <LogOut className="w-5 h-5 shrink-0" />
            <span className="hidden xl:block text-sm font-bold">Sign out</span>
            <span className="xl:hidden text-[11px] font-semibold leading-tight">Sign out</span>
          </button>
        </div>
      </aside>

      {/* Main Workspace Area */}
      <div className="flex-1 min-w-0 flex flex-col lg:min-h-0">
        <header className="h-16 lg:h-[72px] shrink-0 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 border-b border-slate-200/90 bg-white/95 backdrop-blur-md sticky top-0 z-30 lg:static">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className="lg:hidden grid place-items-center w-11 h-11 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-950 truncate">{titles[view]}</h1>
                <span className="hidden md:inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600">
                  {isStaff ? 'Staff' : 'Realtor'}
                </span>
              </div>
              <p className="hidden sm:block text-xs text-slate-500 truncate">{subtitles[view]}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {view !== 'add' && (
              <button
                type="button"
                onClick={() => setView('add')}
                className="hidden sm:inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl bg-[#1E40AF] text-white text-xs font-bold hover:bg-[#17358F] transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add property</span>
              </button>
            )}

            <a
              href="/"
              className="hidden xl:inline-flex items-center gap-1.5 h-10 px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:border-[#1E40AF] hover:text-[#1E40AF] transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>View website</span>
            </a>

            {isStaff && (
              <button
                type="button"
                onClick={() => setView('enquiries')}
                className="relative grid place-items-center w-11 h-11 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 hover:border-[#1E40AF] hover:text-[#1E40AF] transition-colors cursor-pointer"
                aria-label={newEnquiries ? `${newEnquiries} new enquiries` : 'Enquiries'}
              >
                <Bell className="w-[18px] h-[18px]" />
                {newEnquiries > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[19px] h-[19px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-extrabold grid place-items-center ring-2 ring-white">
                    {newEnquiries > 99 ? '99+' : newEnquiries}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setView('settings')}
              className="flex items-center gap-2.5 min-h-11 rounded-xl p-1 lg:pl-3 lg:pr-1.5 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <span className="hidden lg:block text-right max-w-[160px]">
                <span className="block text-sm font-bold text-slate-900 leading-tight truncate">{me.name || me.email}</span>
                <span className="block text-xs text-slate-500 truncate">{roleText}</span>
              </span>
              <Avatar name={me.name || me.email} image={me.image} size={38} />
            </button>
          </div>
        </header>

        {isStaff && (!me.name || !me.phone) && view !== 'settings' && (
          <div className="mx-4 sm:mx-6 lg:mx-8 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1E40AF]/25 bg-[#EFF6FF] px-4 py-3 text-sm text-[#17358F]">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="w-4 h-4 text-[#1E40AF] shrink-0" aria-hidden="true" />
              <span>Your administrator access is ready. Complete your name and phone number before adding properties.</span>
            </div>
            <button
              type="button"
              onClick={() => setView('settings')}
              className="inline-flex items-center h-9 px-3.5 rounded-lg bg-[#1E40AF] text-white text-xs font-bold hover:bg-[#17358F] transition-colors cursor-pointer"
            >
              Complete your profile
            </button>
          </div>
        )}

        <div className={`flex-1 pb-20 lg:pb-0 ${splitView ? 'lg:min-h-0 lg:overflow-hidden' : 'lg:min-h-0 lg:overflow-y-auto'}`}>
          {view === 'overview' && (
            <OverviewView
              me={me}
              listings={listings ?? []}
              enquiries={enquiries ?? []}
              onNavigate={setView}
              onOpenListing={(id) => {
                setListingId(id);
                setView('properties');
              }}
              onOpenEnquiry={(id) => {
                setEnquiryId(id);
                setView('enquiries');
              }}
            />
          )}
          {view === 'properties' && (
            <PropertiesView
              me={me}
              listings={listings}
              enquiries={enquiries ?? []}
              selectedId={listingId}
              onSelect={setListingId}
              onAddProperty={() => setView('add')}
              onOpenEnquiries={(ref) => {
                setEnquiryId(null);
                setView('enquiries');
                setEnquiryRef(ref);
              }}
            />
          )}
          {view === 'enquiries' && isStaff && (
            <EnquiriesView
              enquiries={enquiries}
              listings={listings ?? []}
              selectedId={enquiryId}
              onSelect={setEnquiryId}
              propertyRef={enquiryRef}
              onClearPropertyRef={() => {
                setEnquiryRef(null);
                setEnquiryId(null);
              }}
              onOpenProperty={(id) => {
                setListingId(id);
                setView('properties');
              }}
            />
          )}
          {view === 'add' && (
            <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto">
              <ListingForm me={me} realtors={approvedRealtors} />
            </div>
          )}
          {view === 'people' && isStaff && <PeopleView users={users} me={me} />}
          {view === 'rent' && (isStaff ? <Suspense fallback={<p role="status" className="p-8">Loading rent workspace…</p>}><RentWorkspace /></Suspense> : <p role="alert" className="p-8">Rent Management is available to staff only.</p>)}
          {view === 'settings' && (
            <div className="p-4 sm:p-6 lg:p-8 max-w-3xl mx-auto space-y-5">
              <Card className="p-5 sm:p-7">
                <div className="flex flex-wrap items-center gap-4 pb-6 mb-6 border-b border-slate-100">
                  <Avatar name={me.name || me.email} image={me.image} size={56} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-extrabold text-slate-950 truncate">{me.name || 'Complete your profile'}</h2>
                      <Pill tone={me.isDeveloper ? 'gold' : 'blue'}>{roleText}</Pill>
                    </div>
                    <p className="mt-1 text-sm text-slate-600 truncate">{me.email}</p>
                  </div>
                </div>

                <h3 className="text-base font-extrabold text-slate-900">Contact &amp; agency profile</h3>
                <p className="mt-1 mb-6 text-sm text-slate-600">
                  New listings use these details. Buyers see your name and agency; only the office sees your phone number.
                </p>
                <ProfileForm me={me} />
                {me.hasPassword && <ChangePasswordForm />}
                <div className="mt-8 pt-6 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#1E40AF]" aria-hidden="true" />
                    Signed in as <strong className="font-semibold text-slate-700">{me.email}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => signOut()}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-rose-700 font-bold hover:bg-rose-50 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign out
                  </button>
                </div>
              </Card>
            </div>
          )}
        </div>
      </div>

      {/* Mobile & Tablet Portrait Bottom Tab Bar */}
      <nav
        aria-label="Quick navigation"
        className="lg:hidden fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid auto-cols-fr grid-flow-col max-w-lg mx-auto px-1">
          {mobileTabs.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            const isAlert = item.id === 'enquiries';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center min-h-14 py-1.5 px-1 transition-colors cursor-pointer ${
                  active ? 'text-[#1E40AF]' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {active && <span className="absolute top-0 inset-x-3 h-0.5 rounded-b-full bg-[#1E40AF]" aria-hidden="true" />}
                <span className="relative">
                  <Icon className="w-5 h-5" />
                  {item.badge ? (
                    <span
                      className={`absolute -top-1.5 -right-2.5 min-w-[17px] h-[17px] px-1 rounded-full text-[10px] font-extrabold grid place-items-center ${
                        isAlert ? 'bg-rose-600 text-white' : 'bg-amber-600 text-white'
                      }`}
                    >
                      {item.badge > 99 ? '99+' : item.badge}
                    </span>
                  ) : null}
                </span>
                <span className="mt-1 text-[11px] font-bold leading-none truncate max-w-full">{item.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Mobile & Tablet Slide-over Drawer */}
      {menuOpen && (
        <div className="lg:hidden fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Menu">
          <button
            type="button"
            className="absolute inset-0 bg-[#081730]/60 backdrop-blur-xs"
            onClick={() => setMenuOpen(false)}
            aria-label="Close menu"
          />
          <div className="absolute inset-y-0 left-0 w-[300px] max-w-[86vw] bg-white flex flex-col shadow-2xl">
            <div className="p-5 bg-[#081730] text-white">
              <div className="flex items-center justify-between gap-3">
                <BrandLogo inverted />
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  className="grid place-items-center w-10 h-10 rounded-xl bg-white/10 text-white hover:bg-white/20 cursor-pointer shrink-0"
                  aria-label="Close menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="mt-5 flex items-center gap-3 pt-4 border-t border-white/10">
                <Avatar name={me.name || me.email} image={me.image} size={40} />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white truncate">{me.name || me.email}</p>
                  <p className="text-xs text-blue-200 truncate">{roleText}</p>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {[...nav, { id: 'settings' as const, label: settingsLabel, shortLabel: 'Profile', icon: Settings }].map((item) => {
                const Icon = item.icon;
                const active = view === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setView(item.id)}
                    className={`w-full flex items-center gap-3 min-h-11 px-3.5 rounded-xl text-sm font-bold transition-colors cursor-pointer ${
                      active ? 'bg-[#EFF6FF] text-[#1E40AF]' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-5 h-5 shrink-0" />
                    <span className="flex-1 text-left">{item.label}</span>
                    {'badge' in item && item.badge ? (
                      <span className="min-w-[22px] h-5 px-1.5 rounded-full bg-rose-600 text-white text-[11px] font-extrabold grid place-items-center">
                        {item.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            <div className="p-3 border-t border-slate-200 space-y-1">
              <a
                href="/"
                className="flex items-center gap-3 min-h-11 px-3.5 rounded-xl text-sm font-bold text-slate-700 hover:bg-slate-100"
              >
                <ExternalLink className="w-5 h-5" />
                View website
              </a>
              <button
                type="button"
                onClick={() => signOut()}
                className="w-full flex items-center gap-3 min-h-11 px-3.5 rounded-xl text-sm font-bold text-rose-700 hover:bg-rose-50 cursor-pointer"
              >
                <LogOut className="w-5 h-5" />
                Sign out
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
