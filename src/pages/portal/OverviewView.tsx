import React from 'react';
import { ArrowRight, Building2, CalendarClock, Clock, Inbox, Plus, Star } from 'lucide-react';
import { Avatar, Card, EmptyState, Pill, enquiryStatusMeta, listingStatus, timeAgo, type Enquiry, type Listing, type Me, type PortalView } from './shared';

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

function StatCard({ label, value, hint, icon: Icon, accent, onClick }: {
  label: string;
  value: number | string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
  onClick?: () => void;
}) {
  return (
    <button type="button" onClick={onClick} className="text-left rounded-2xl border border-[#E6E8F2] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] hover:shadow-[0_6px_20px_rgba(15,23,42,0.08)] transition-shadow">
      <span className={`grid place-items-center w-10 h-10 rounded-xl ${accent}`}><Icon className="w-5 h-5" /></span>
      <span className="mt-4 block text-2xl font-extrabold text-slate-950 tabular-nums">{value}</span>
      <span className="block text-sm font-bold text-slate-700">{label}</span>
      <span className="block mt-0.5 text-xs text-slate-500">{hint}</span>
    </button>
  );
}

export function OverviewView({
  me,
  listings,
  enquiries,
  onNavigate,
  onOpenListing,
  onOpenEnquiry,
}: {
  me: Me;
  listings: Listing[];
  enquiries: Enquiry[];
  onNavigate: (view: PortalView) => void;
  onOpenListing: (id: string) => void;
  onOpenEnquiry: (id: string) => void;
}) {
  const isStaff = me.role === 'staff';
  const live = listings.filter((item) => item.moderationStatus === 'approved');
  const pending = listings.filter((item) => item.moderationStatus === 'pending_review');
  const newEnquiries = enquiries.filter((item) => item.status === 'new');
  const inspections = enquiries.filter((item) => item.type === 'Inspection Request' && item.status !== 'closed');
  const firstName = (me.name ?? '').split(' ')[0];

  return (
    <div className="p-4 sm:p-6 xl:p-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500">{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h2 className="mt-1 text-2xl font-extrabold text-slate-950">{greeting()}{firstName ? `, ${firstName}` : ''}</h2>
        </div>
        <button onClick={() => onNavigate('add')} className="inline-flex items-center gap-2 h-11 px-5 rounded-xl bg-[#1E40AF] text-white text-sm font-bold hover:bg-[#17358F] self-start"><Plus className="w-4 h-4" />Add property</button>
      </div>

      {!isStaff && (
        <p className="rounded-2xl border border-[#D9E0F7] bg-[#E8EDFB] px-5 py-3 text-sm font-semibold text-[#17358F]">
          {me.monthlyPostLimit === undefined
            ? `${me.postsThisMonth} posted this month. No monthly limit is set.`
            : `${me.postsThisMonth} of ${me.monthlyPostLimit} posts used this month.`}
        </p>
      )}

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard label="Live properties" value={live.length} hint={`${listings.length} in total`} icon={Building2} accent="bg-emerald-50 text-emerald-600" onClick={() => onNavigate('properties')} />
        {isStaff ? (
          <>
            <StatCard label="New enquiries" value={newEnquiries.length} hint="Waiting for a reply" icon={Inbox} accent="bg-rose-50 text-rose-600" onClick={() => onNavigate('enquiries')} />
            <StatCard label="Inspection requests" value={inspections.length} hint="Open requests" icon={CalendarClock} accent="bg-[#F1EEFF] text-[#5B4BD6]" onClick={() => onNavigate('enquiries')} />
            <StatCard label="Awaiting review" value={pending.length} hint="Not yet on the website" icon={Clock} accent="bg-amber-50 text-amber-600" onClick={() => onNavigate('properties')} />
          </>
        ) : (
          <>
            <StatCard label="Under offer" value={live.filter((item) => item.availability === 'Under Offer').length} hint="Buyers in progress" icon={Clock} accent="bg-amber-50 text-amber-600" onClick={() => onNavigate('properties')} />
            <StatCard label="Sold or let" value={live.filter((item) => ['Sold', 'Rented', 'Leased'].includes(item.availability)).length} hint="Completed" icon={Star} accent="bg-[#F1EEFF] text-[#5B4BD6]" onClick={() => onNavigate('properties')} />
            <StatCard label="Posts this month" value={me.postsThisMonth} hint={me.monthlyPostLimit === undefined ? 'No limit set' : `Limit ${me.monthlyPostLimit}`} icon={Plus} accent="bg-[#E8EDFB] text-[#1E40AF]" onClick={() => onNavigate('add')} />
          </>
        )}
      </div>

      <div className={`grid gap-5 ${isStaff ? 'xl:grid-cols-2' : ''}`}>
        {isStaff && (
          <Card>
            <div className="flex items-center justify-between p-5 pb-3">
              <h3 className="text-base font-extrabold text-slate-900">Latest enquiries</h3>
              <button onClick={() => onNavigate('enquiries')} className="inline-flex items-center gap-1 text-xs font-bold text-[#1E40AF]">View all<ArrowRight className="w-3.5 h-3.5" /></button>
            </div>
            {enquiries.length === 0 ? (
              <EmptyState icon={Inbox} title="No enquiries yet" body="Messages sent from the website appear here." />
            ) : (
              <ul className="px-2 pb-2">
                {enquiries.slice(0, 6).map((item) => {
                  const meta = enquiryStatusMeta[item.status];
                  return (
                    <li key={item._id}>
                      <button onClick={() => onOpenEnquiry(item._id)} className="w-full flex items-center gap-3 rounded-xl p-3 text-left hover:bg-[#F7F8FC]">
                        <Avatar name={item.name} size={36} />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-bold text-slate-900 truncate">{item.name}</span>
                          <span className="block text-xs text-slate-500 truncate">{item.type}{item.propertyRef ? ` · ${item.propertyRef}` : ''} · {timeAgo(item._creationTime)}</span>
                        </span>
                        <Pill tone={meta.tone}>{meta.label}</Pill>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        )}

        <Card>
          <div className="flex items-center justify-between p-5 pb-3">
            <h3 className="text-base font-extrabold text-slate-900">{isStaff ? 'Recently updated properties' : 'Your properties'}</h3>
            <button onClick={() => onNavigate('properties')} className="inline-flex items-center gap-1 text-xs font-bold text-[#1E40AF]">View all<ArrowRight className="w-3.5 h-3.5" /></button>
          </div>
          {listings.length === 0 ? (
            <EmptyState icon={Building2} title="No properties yet" body="Add a property and it will appear here." />
          ) : (
            <ul className="px-2 pb-2">
              {[...listings].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 6).map((item) => {
                const status = listingStatus(item);
                return (
                  <li key={item._id}>
                    <button onClick={() => onOpenListing(item._id)} className="w-full flex items-center gap-3 rounded-xl p-3 text-left hover:bg-[#F7F8FC]">
                      <span className="w-12 h-12 shrink-0 rounded-xl overflow-hidden bg-slate-100">
                        {item.photoUrls[0] && <img src={item.photoUrls[0]} alt="" loading="lazy" className="w-full h-full object-cover" />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-bold text-slate-900 truncate">{item.title}</span>
                        <span className="block text-xs text-slate-500 truncate">{item.area}, {item.city} · {item.priceDisplay}</span>
                      </span>
                      <Pill tone={status.tone}>{status.label}</Pill>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
