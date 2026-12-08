import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Building2,
  ExternalLink,
  LayoutGrid,
  LogOut,
  Menu,
  MessagesSquare,
  PlusCircle,
  Settings,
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
import { Avatar, Card, type Me, type PortalView } from './shared';

const views: PortalView[] = ['overview', 'properties', 'enquiries', 'add', 'people', 'settings'];

function initialView(): PortalView {
  if (typeof window === 'undefined') return 'overview';
  const hash = window.location.hash.replace('#', '') as PortalView;
  return views.includes(hash) ? hash : 'overview';
}

export function PortalWorkspace({ me }: { me: Me }) {
  const isStaff = me.role === 'staff';
  const { signOut } = useAuthActions();
  const [view, setViewState] = useState<PortalView>(initialView);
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
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenuOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [menuOpen]);

  const peopleLabel = me.isDeveloper ? 'Staff & realtor access' : 'Realtor access';
  const nav: Array<{ id: PortalView; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { id: 'overview', label: 'Overview', icon: LayoutGrid },
    { id: 'properties', label: isStaff ? 'Properties' : 'My properties', icon: Building2 },
    ...(isStaff ? [{ id: 'enquiries' as const, label: 'Enquiries', icon: MessagesSquare, badge: newEnquiries }] : []),
    { id: 'add', label: 'Add property', icon: PlusCircle },
    ...(isStaff ? [{ id: 'people' as const, label: peopleLabel, icon: Users }] : []),
  ];
  const settingsLabel = me.hasPassword ? 'Profile & password' : 'Profile';
  const titles: Record<PortalView, string> = {
    overview: 'Overview',
    properties: isStaff ? 'Properties' : 'My properties',
    enquiries: 'Enquiries',
    add: 'Add property',
    people: peopleLabel,
    settings: settingsLabel,
  };
  const roleText = me.isDeveloper ? 'Developer administrator' : isStaff ? 'Staff member' : me.agencyName || 'Realtor';
  const splitView = view === 'properties' || view === 'enquiries';

  const railButton = (item: { id: PortalView; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }) => {
    const Icon = item.icon;
    const active = view === item.id;
    return (
      <button
        key={item.id}
        type="button"
        onClick={() => setView(item.id)}
        aria-current={active ? 'page' : undefined}
        className={`group relative grid place-items-center w-11 h-11 rounded-xl transition-colors ${active ? 'bg-[#E8EDFB] text-[#1E40AF]' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700'}`}
      >
        {active && <span className="absolute -left-[20px] top-2 bottom-2 w-1 rounded-r-full bg-[#1E40AF]" aria-hidden="true" />}
        <Icon className="w-5 h-5" />
        <span className="sr-only">{item.label}</span>
        {item.badge ? <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold grid place-items-center" aria-label={`${item.badge} new`}>{item.badge > 99 ? '99+' : item.badge}</span> : null}
        <span className="pointer-events-none absolute left-full ml-3 whitespace-nowrap rounded-lg bg-[#0B1F3A] px-2.5 py-1.5 text-xs font-semibold text-white opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity z-50" aria-hidden="true">{item.label}</span>
      </button>
    );
  };

  return (
    <main className="min-h-screen lg:h-screen bg-[linear-gradient(135deg,#E3E8FA_0%,#EEEAFB_55%,#E6EEFA_100%)] text-slate-950 lg:p-4 xl:p-5">
      <div className="min-h-screen lg:min-h-0 lg:h-full flex bg-white lg:rounded-[28px] lg:shadow-[0_20px_60px_rgba(30,64,175,0.12)] lg:overflow-hidden">
        <nav aria-label="Dashboard" className="hidden lg:flex w-[84px] shrink-0 flex-col items-center gap-2 py-5 border-r border-[#EEF0F6]">
          <a href="/" title="View public website" className="mb-5 grid place-items-center w-11 h-11 rounded-2xl bg-[#0B1F3A] overflow-hidden">
            <img src="/favicon.png" alt="Naeleseneh Properties" className="w-8 h-8 object-contain" />
          </a>
          {nav.map(railButton)}
          <div className="mt-auto flex flex-col items-center gap-2">
            {railButton({ id: 'settings', label: settingsLabel, icon: Settings })}
            <button type="button" onClick={() => signOut()} title="Sign out" className="grid place-items-center w-11 h-11 rounded-xl text-slate-500 hover:bg-rose-50 hover:text-rose-600">
              <LogOut className="w-5 h-5" /><span className="sr-only">Sign out</span>
            </button>
          </div>
        </nav>

        <div className="flex-1 min-w-0 flex flex-col lg:min-h-0">
          <header className="h-[68px] lg:h-[76px] shrink-0 px-4 sm:px-6 flex items-center justify-between gap-3 border-b border-[#EEF0F6] bg-white sticky top-0 z-30 lg:static">
            <div className="flex items-center gap-3 min-w-0">
              <button onClick={() => setMenuOpen(true)} className="lg:hidden grid place-items-center w-10 h-10 rounded-xl border border-[#E6E8F2]" aria-label="Open menu"><Menu className="w-5 h-5" /></button>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-extrabold text-slate-950 truncate">{titles[view]}</h1>
                <p className="hidden sm:block text-xs text-slate-500">{isStaff ? 'Administration workspace' : 'Realtor workspace'}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 sm:gap-4">
              <a href="/" className="hidden md:inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-[#1E40AF]"><ExternalLink className="w-3.5 h-3.5" />View website</a>
              {isStaff && (
                <button onClick={() => setView('enquiries')} className="relative grid place-items-center w-10 h-10 rounded-full bg-[#F1F3F9] text-slate-600 hover:text-[#1E40AF]" aria-label={newEnquiries ? `${newEnquiries} new enquiries` : 'Enquiries'}>
                  <Bell className="w-[18px] h-[18px]" />
                  {newEnquiries > 0 && <span className="absolute top-1.5 right-2 w-2.5 h-2.5 rounded-full bg-rose-600 ring-2 ring-white" />}
                </button>
              )}
              <button onClick={() => setView('settings')} className="flex items-center gap-3 rounded-full sm:pl-3 hover:bg-[#F7F8FC]">
                <span className="hidden sm:block text-right">
                  <span className="block text-sm font-bold text-slate-900 leading-tight">{me.name || me.email}</span>
                  <span className="block text-xs text-slate-500">{roleText}</span>
                </span>
                <Avatar name={me.name || me.email} image={me.image} size={40} />
              </button>
            </div>
          </header>

          {isStaff && (!me.name || !me.phone) && view !== 'settings' && (
            <div className="mx-4 sm:mx-6 mt-4 rounded-xl border border-[#D9E0F7] bg-[#E8EDFB] px-4 py-3 text-sm text-[#17358F]">
              Your administrator access is ready. <button onClick={() => setView('settings')} className="font-bold underline">Complete your profile</button> before adding properties.
            </div>
          )}

          <div className={`flex-1 bg-[#FBFBFE] ${splitView ? 'lg:min-h-0 lg:overflow-hidden' : 'lg:min-h-0 lg:overflow-y-auto'}`}>
            {view === 'overview' && (
              <OverviewView
                me={me}
                listings={listings ?? []}
                enquiries={enquiries ?? []}
                onNavigate={setView}
                onOpenListing={(id) => { setListingId(id); setView('properties'); }}
                onOpenEnquiry={(id) => { setEnquiryId(id); setView('enquiries'); }}
              />
            )}
            {view === 'properties' && (
              <PropertiesView
                me={me}
                listings={listings}
                enquiries={enquiries ?? []}
                selectedId={listingId}
                onSelect={setListingId}
                onOpenEnquiries={(ref) => { setEnquiryId(null); setView('enquiries'); setEnquiryRef(ref); }}
              />
            )}
            {view === 'enquiries' && isStaff && (
              <EnquiriesView
                enquiries={enquiries}
                listings={listings ?? []}
                selectedId={enquiryId}
                onSelect={setEnquiryId}
                propertyRef={enquiryRef}
                onClearPropertyRef={() => { setEnquiryRef(null); setEnquiryId(null); }}
                onOpenProperty={(id) => { setListingId(id); setView('properties'); }}
              />
            )}
            {view === 'add' && (
              <div className="p-4 sm:p-6 xl:p-8 max-w-4xl">
                <ListingForm me={me} realtors={approvedRealtors} />
              </div>
            )}
            {view === 'people' && isStaff && <PeopleView users={users} me={me} />}
            {view === 'settings' && (
              <div className="p-4 sm:p-6 xl:p-8 max-w-3xl">
                <Card className="p-5 sm:p-7">
                  <h2 className="text-lg font-extrabold">Profile</h2>
                  <p className="mt-1 mb-6 text-sm text-slate-500">New listings use these details. Buyers see your name and agency; only the office sees your phone number.</p>
                  <ProfileForm me={me} />
                  {me.hasPassword && <ChangePasswordForm />}
                  <p className="mt-8 pt-6 border-t border-slate-100 text-xs text-slate-500">Signed in as {me.email}</p>
                </Card>
              </div>
            )}
          </div>
        </div>
      </div>

      {menuOpen && (
        <div className="lg:hidden fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Menu">
          <button className="absolute inset-0 bg-slate-950/40" onClick={() => setMenuOpen(false)} aria-label="Close menu" />
          <div className="absolute inset-y-0 left-0 w-[280px] max-w-[85vw] bg-white p-5 flex flex-col shadow-xl">
            <div className="flex items-center justify-between gap-3">
              <BrandLogo />
              <button onClick={() => setMenuOpen(false)} className="grid place-items-center w-9 h-9 rounded-lg hover:bg-slate-100" aria-label="Close menu"><X className="w-5 h-5" /></button>
            </div>
            <div className="mt-8 space-y-1">
              {[...nav, { id: 'settings' as const, label: settingsLabel, icon: Settings }].map((item) => {
                const Icon = item.icon;
                const active = view === item.id;
                return (
                  <button key={item.id} onClick={() => setView(item.id)} className={`w-full flex items-center gap-3 h-11 px-3 rounded-xl text-sm font-bold ${active ? 'bg-[#E8EDFB] text-[#1E40AF]' : 'text-slate-600 hover:bg-slate-50'}`}>
                    <Icon className="w-5 h-5" />
                    <span className="flex-1 text-left">{item.label}</span>
                    {'badge' in item && item.badge ? <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-600 text-white text-[11px] grid place-items-center">{item.badge}</span> : null}
                  </button>
                );
              })}
            </div>
            <div className="mt-auto pt-5 border-t border-slate-100 space-y-1">
              <a href="/" className="flex items-center gap-3 h-11 px-3 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-50"><ExternalLink className="w-5 h-5" />View website</a>
              <button onClick={() => signOut()} className="w-full flex items-center gap-3 h-11 px-3 rounded-xl text-sm font-bold text-rose-600 hover:bg-rose-50"><LogOut className="w-5 h-5" />Sign out</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
