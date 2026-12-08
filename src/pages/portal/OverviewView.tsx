import React from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  Inbox,
  Plus,
  Star,
} from 'lucide-react';
import {
  Avatar,
  Card,
  EmptyState,
  Pill,
  enquiryStatusMeta,
  listingStatus,
  timeAgo,
  type Enquiry,
  type Listing,
  type Me,
  type PortalView,
} from './shared';

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  accent,
  highlight = false,
  onClick,
}: {
  label: string;
  value: number | string;
  hint: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
  highlight?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group text-left rounded-2xl border p-4 sm:p-5 bg-white transition-all cursor-pointer ${
        highlight
          ? 'border-rose-200 shadow-[0_4px_20px_-8px_rgba(225,29,72,0.18)] hover:border-rose-300'
          : 'border-slate-200/90 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_8px_24px_-16px_rgba(15,23,42,0.10)] hover:border-[#1E40AF]/40 hover:shadow-[0_10px_28px_-14px_rgba(30,64,175,0.18)]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={`grid place-items-center w-10 h-10 rounded-xl shrink-0 ${accent}`}>
          <Icon className="w-5 h-5" />
        </span>
        <ArrowUpRight
          className="w-4 h-4 text-slate-400 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#1E40AF]"
          aria-hidden="true"
        />
      </div>
      <span className="mt-3.5 block text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 tabular-nums">
        {value}
      </span>
      <span className="mt-0.5 block text-sm font-bold text-slate-800 leading-snug">{label}</span>
      <span className="block mt-0.5 text-xs text-slate-500 truncate">{hint}</span>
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
  const featuredCount = live.filter((item) => item.featured).length;
  const newEnquiries = enquiries.filter((item) => item.status === 'new');
  const inspections = enquiries.filter((item) => item.type === 'Inspection Request' && item.status !== 'closed');
  const firstName = (me.name ?? '').trim().split(/\s+/)[0];

  const quotaPct =
    !isStaff && me.monthlyPostLimit && me.monthlyPostLimit > 0
      ? Math.min(100, Math.round((me.postsThisMonth / me.monthlyPostLimit) * 100))
      : null;

  const statusHeadline = isStaff
    ? newEnquiries.length > 0 || pending.length > 0
      ? [
          newEnquiries.length > 0 ? `${newEnquiries.length} new ${newEnquiries.length === 1 ? 'enquiry' : 'enquiries'}` : null,
          pending.length > 0 ? `${pending.length} ${pending.length === 1 ? 'listing' : 'listings'} awaiting review` : null,
        ]
          .filter(Boolean)
          .join(' and ') + ' need your attention.'
      : 'All website enquiries and property listings are up to date.'
    : me.monthlyPostLimit === undefined
      ? `${me.postsThisMonth} ${me.postsThisMonth === 1 ? 'property' : 'properties'} posted this month. No monthly posting limit is set.`
      : `${me.postsThisMonth} of ${me.monthlyPostLimit} monthly listing slots used.`;

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Architectural Navy Welcome Banner */}
      <section className="relative isolate overflow-hidden rounded-2xl bg-[#0B1F3A] text-white p-5 sm:p-6 lg:p-7 shadow-[0_14px_34px_-16px_rgba(8,23,48,0.45)]">
        <div
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(42rem_22rem_at_90%_-15%,rgba(59,130,246,0.42),transparent_70%),radial-gradient(24rem_16rem_at_10%_120%,rgba(214,178,101,0.18),transparent_70%)]"
          aria-hidden="true"
        />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="min-w-0 max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#D6B265]">
              {new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
            <h2 className="mt-1.5 text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              {greeting()}{firstName ? `, ${firstName}` : ''}
            </h2>
            <p className="mt-2 text-sm sm:text-base text-blue-100 leading-relaxed">{statusHeadline}</p>

            {quotaPct !== null && (
              <div className="mt-4 max-w-sm">
                <div className="h-2 rounded-full bg-white/15 overflow-hidden" aria-hidden="true">
                  <div
                    className={`h-full rounded-full transition-all ${quotaPct >= 90 ? 'bg-amber-400' : 'bg-[#D6B265]'}`}
                    style={{ width: `${quotaPct}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('add')}
              className="inline-flex items-center justify-center gap-2 min-h-11 px-5 rounded-xl bg-white text-[#0B1F3A] text-sm font-extrabold hover:bg-blue-50 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add property
            </button>
            {isStaff && newEnquiries.length > 0 ? (
              <button
                type="button"
                onClick={() => onNavigate('enquiries')}
                className="inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-xl border border-white/30 bg-white/10 text-white text-sm font-bold hover:bg-white/15 transition-colors cursor-pointer"
              >
                <Inbox className="w-4 h-4" />
                Open inbox ({newEnquiries.length})
              </button>
            ) : (
              <a
                href="/properties"
                className="inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-xl border border-white/25 text-white text-sm font-bold hover:bg-white/10 transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
                Live catalogue
              </a>
            )}
          </div>
        </div>
      </section>

      {/* KPI Metrics Strip: 2x2 on phones, 4-across on tablet & desktop */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          label="Live properties"
          value={live.length}
          hint={isStaff ? `${featuredCount} featured · ${listings.length} total` : `${listings.length} in total`}
          icon={Building2}
          accent="bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/15"
          onClick={() => onNavigate('properties')}
        />
        {isStaff ? (
          <>
            <StatCard
              label="New enquiries"
              value={newEnquiries.length}
              hint={newEnquiries.length > 0 ? 'Waiting for a reply' : 'Inbox caught up'}
              icon={Inbox}
              accent="bg-rose-50 text-rose-700 ring-1 ring-rose-600/15"
              highlight={newEnquiries.length > 0}
              onClick={() => onNavigate('enquiries')}
            />
            <StatCard
              label="Inspection requests"
              value={inspections.length}
              hint="Open viewing requests"
              icon={CalendarClock}
              accent="bg-[#FEF9EC] text-[#9A6B16] ring-1 ring-[#D6B265]/40"
              onClick={() => onNavigate('enquiries')}
            />
            <StatCard
              label="Awaiting review"
              value={pending.length}
              hint={pending.length > 0 ? 'Pending approval' : 'No pending reviews'}
              icon={Clock}
              accent="bg-amber-50 text-amber-700 ring-1 ring-amber-600/20"
              onClick={() => onNavigate('properties')}
            />
          </>
        ) : (
          <>
            <StatCard
              label="Under offer"
              value={live.filter((item) => item.availability === 'Under Offer').length}
              hint="Buyers in progress"
              icon={Clock}
              accent="bg-amber-50 text-amber-700 ring-1 ring-amber-600/20"
              onClick={() => onNavigate('properties')}
            />
            <StatCard
              label="Sold or let"
              value={live.filter((item) => ['Sold', 'Rented', 'Leased'].includes(item.availability)).length}
              hint="Completed deals"
              icon={CheckCircle2}
              accent="bg-[#FEF9EC] text-[#9A6B16] ring-1 ring-[#D6B265]/40"
              onClick={() => onNavigate('properties')}
            />
            <StatCard
              label="Posts this month"
              value={me.postsThisMonth}
              hint={me.monthlyPostLimit === undefined ? 'No limit set' : `Monthly limit ${me.monthlyPostLimit}`}
              icon={Plus}
              accent="bg-[#EFF6FF] text-[#1E40AF] ring-1 ring-[#1E40AF]/20"
              onClick={() => onNavigate('add')}
            />
          </>
        )}
      </div>

      {/* Activity Panels: Side-by-side on tablet landscape & desktop */}
      <div className={`grid gap-5 ${isStaff ? 'lg:grid-cols-2' : ''}`}>
        {isStaff && (
          <Card className="flex flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-extrabold text-slate-950">Latest enquiries</h3>
                <p className="text-xs text-slate-500">Buyer questions and inspection requests</p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('enquiries')}
                className="inline-flex items-center gap-1.5 min-h-9 px-3 rounded-lg text-xs font-bold text-[#1E40AF] hover:bg-[#EFF6FF] transition-colors cursor-pointer shrink-0"
              >
                View all
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {enquiries.length === 0 ? (
              <EmptyState
                icon={Inbox}
                title="No enquiries yet"
                body="Messages and inspection requests sent from the website appear here automatically."
              />
            ) : (
              <ul className="divide-y divide-slate-100">
                {enquiries.slice(0, 6).map((item) => {
                  const meta = enquiryStatusMeta[item.status];
                  const isNew = item.status === 'new';
                  return (
                    <li key={item._id}>
                      <button
                        type="button"
                        onClick={() => onOpenEnquiry(item._id)}
                        className="w-full flex items-start sm:items-center gap-3.5 px-5 py-3.5 text-left hover:bg-slate-50/90 transition-colors cursor-pointer"
                      >
                        <span className="relative mt-0.5 sm:mt-0 shrink-0">
                          <Avatar name={item.name} size={38} />
                          {isNew && (
                            <span
                              className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-rose-600 ring-2 ring-white"
                              aria-hidden="true"
                            />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className={`text-sm truncate ${isNew ? 'font-extrabold text-slate-950' : 'font-bold text-slate-800'}`}>
                              {item.name}
                            </span>
                            <span className="text-xs text-slate-400 shrink-0">· {timeAgo(item._creationTime)}</span>
                          </span>
                          <span className="mt-0.5 block text-xs text-slate-500 truncate">
                            {item.type}
                            {item.propertyRef && (
                              <>
                                {' · '}
                                <span className="font-mono font-semibold text-slate-700">{item.propertyRef}</span>
                              </>
                            )}
                          </span>
                        </span>
                        <span className="shrink-0">
                          <Pill tone={meta.tone}>{meta.label}</Pill>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        )}

        <Card className="flex flex-col overflow-hidden">
          <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100">
            <div>
              <h3 className="text-base font-extrabold text-slate-950">
                {isStaff ? 'Recently updated properties' : 'Your properties'}
              </h3>
              <p className="text-xs text-slate-500">
                {isStaff ? 'Latest additions and status updates' : 'Manage pricing, photos and availability'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('properties')}
              className="inline-flex items-center gap-1.5 min-h-9 px-3 rounded-lg text-xs font-bold text-[#1E40AF] hover:bg-[#EFF6FF] transition-colors cursor-pointer shrink-0"
            >
              View all
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {listings.length === 0 ? (
            <EmptyState
              icon={Building2}
              title="No properties yet"
              body="Publish your first listing with photographs, pricing and title documentation."
              action={
                <button
                  type="button"
                  onClick={() => onNavigate('add')}
                  className="inline-flex items-center gap-2 min-h-10 px-4 rounded-xl bg-[#1E40AF] text-white text-xs font-bold hover:bg-[#17358F] transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add a property
                </button>
              }
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {[...listings]
                .sort((a, b) => b.updatedAt - a.updatedAt)
                .slice(0, 6)
                .map((item) => {
                  const status = listingStatus(item);
                  return (
                    <li key={item._id}>
                      <button
                        type="button"
                        onClick={() => onOpenListing(item._id)}
                        className="w-full flex items-center gap-3.5 px-5 py-3.5 text-left hover:bg-slate-50/90 transition-colors cursor-pointer"
                      >
                        <span className="relative w-14 h-14 shrink-0 rounded-xl overflow-hidden bg-slate-100 ring-1 ring-slate-200/70 grid place-items-center">
                          {item.photoUrls[0] ? (
                            <img src={item.photoUrls[0]} alt="" loading="lazy" className="w-full h-full object-cover" />
                          ) : (
                            <Building2 className="w-5 h-5 text-slate-400" />
                          )}
                          {item.featured && (
                            <span
                              className="absolute bottom-1 left-1 grid place-items-center w-4.5 h-4.5 rounded-full bg-[#D6B265] shadow-xs"
                              title="Featured on home page"
                            >
                              <Star className="w-2.5 h-2.5 text-white fill-white" />
                            </span>
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-bold text-slate-900 truncate">{item.title}</span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
                            <span className="truncate">
                              {item.area}, {item.city}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-bold text-[#1E40AF] tabular-nums">{item.priceDisplay}</span>
                          </span>
                        </span>
                        <span className="shrink-0">
                          <Pill tone={status.tone}>{status.label}</Pill>
                        </span>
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
