import React, { useMemo, useState } from 'react';
import { MailPlus, Shield, UserCheck, Users } from 'lucide-react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import {
  Avatar,
  Card,
  EmptyState,
  ListSkeleton,
  Notice,
  Pill,
  SearchBox,
  inputClass,
  useRunner,
  type Account,
  type Me,
} from './shared';

type RoleFilter = 'all' | 'staff' | 'realtor' | 'none';

function roleLabel(user: Account) {
  if (user.isDeveloper) return 'Developer administrator';
  if (user.role === 'staff') return 'Staff';
  if (user.role === 'realtor') return 'Realtor';
  return 'Member';
}

function accessPill(user: Account) {
  if (user.role === 'none') {
    return user.approvalStatus === 'rejected' ? <Pill tone="rose">Access removed</Pill> : <Pill tone="slate">Browsing only</Pill>;
  }
  if (user.approvalStatus === 'approved') return <Pill tone="green">Active</Pill>;
  if (user.approvalStatus === 'suspended') return <Pill tone="amber">Suspended</Pill>;
  return <Pill tone="slate">{user.approvalStatus}</Pill>;
}

function PostLimitField({ user, onSave, busy }: { user: Account; onSave: (limit: number | null) => void; busy: boolean }) {
  const [value, setValue] = useState<string>(user.monthlyPostLimit === undefined ? '' : String(user.monthlyPostLimit));

  return (
    <form
      className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600"
      onSubmit={(event) => {
        event.preventDefault();
        const trimmed = value.trim();
        onSave(trimmed === '' ? null : Number(trimmed));
      }}
    >
      <label className="inline-flex items-center gap-2 font-bold text-slate-700">
        <span>Posts / month</span>
        <input
          name="limit"
          type="number"
          min="0"
          max="1000"
          step="1"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="No limit"
          className="w-24 h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-bold text-slate-900 focus:border-[#1E40AF] focus:outline-none"
        />
      </label>
      <div className="inline-flex items-center gap-1" aria-label="Subscription plan presets">
        {[
          { label: '20', next: '20', title: 'Set 20 listings/month plan' },
          { label: '50', next: '50', title: 'Set 50 listings/month plan' },
          { label: 'Unlimited', next: '', title: 'Remove monthly limit' },
        ].map((preset) => (
          <button
            key={preset.label}
            type="button"
            title={preset.title}
            disabled={busy}
            onClick={() => {
              setValue(preset.next);
              onSave(preset.next === '' ? null : Number(preset.next));
            }}
            className={`h-9 px-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              value === preset.next
                ? 'bg-[#EFF6FF] text-[#1E40AF] ring-1 ring-[#1E40AF]/25'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
            }`}
          >
            {preset.label}
          </button>
        ))}
      </div>
      <button
        type="submit"
        disabled={busy}
        className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-slate-800 font-bold hover:border-[#1E40AF] hover:text-[#1E40AF] disabled:opacity-50 cursor-pointer"
      >
        Save limit
      </button>
      <span className="text-slate-500 tabular-nums">{user.postsThisMonth} posted this month</span>
    </form>
  );
}

export function PeopleView({ users, me }: { users: Account[] | undefined; me: Me }) {
  const setAccess = useMutation(api.roles.setAccess);
  const invite = useMutation(api.roles.invite);
  const cancelInvite = useMutation(api.roles.cancelInvite);
  const setPostLimit = useMutation(api.roles.setPostLimit);
  const invites = useQuery(api.roles.listInvites) ?? [];
  const { busy, message, run } = useRunner();
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');

  const counts = useMemo(() => {
    const all = users ?? [];
    return {
      all: all.length,
      staff: all.filter((u) => u.role === 'staff').length,
      realtor: all.filter((u) => u.role === 'realtor').length,
      activeRealtors: all.filter((u) => u.role === 'realtor' && u.approvalStatus === 'approved').length,
      none: all.filter((u) => u.role === 'none').length,
    };
  }, [users]);

  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (users ?? []).filter(
      (user) =>
        (roleFilter === 'all' || user.role === roleFilter) &&
        (!term || `${user.name ?? ''} ${user.email ?? ''} ${user.agencyName ?? ''} ${user.phone ?? ''}`.toLowerCase().includes(term)),
    );
  }, [users, search, roleFilter]);

  const update = (userId: Id<'users'>, role: 'none' | 'realtor' | 'staff', approvalStatus: 'approved' | 'rejected' | 'suspended') =>
    run(async () => {
      await setAccess({ userId, role, approvalStatus });
      return 'Account access updated.';
    });

  const tabs: Array<{ id: RoleFilter; label: string; count: number }> = [
    { id: 'all', label: 'Everyone', count: counts.all },
    { id: 'staff', label: 'Staff', count: counts.staff },
    { id: 'realtor', label: 'Realtors', count: counts.realtor },
    { id: 'none', label: 'Members', count: counts.none },
  ];

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-5 max-w-6xl mx-auto">
      <div>
        <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950">
          {me.isDeveloper ? 'Staff & realtor access' : 'Realtor access'}
        </h2>
        <p className="mt-1 text-sm text-slate-600 max-w-3xl leading-relaxed">
          Allow an email address and access activates automatically as soon as that person signs in with Google or a password. Share the sign-in link directly after allowing their email.
        </p>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Card className="p-4">
          <span className="flex items-center gap-2 text-xs font-bold text-slate-500">
            <Users className="w-4 h-4 text-[#1E40AF]" />
            Total accounts
          </span>
          <span className="mt-2 block text-2xl font-extrabold text-slate-950 tabular-nums">{counts.all}</span>
        </Card>
        <Card className="p-4">
          <span className="flex items-center gap-2 text-xs font-bold text-slate-500">
            <UserCheck className="w-4 h-4 text-emerald-600" />
            Active realtors
          </span>
          <span className="mt-2 block text-2xl font-extrabold text-slate-950 tabular-nums">{counts.activeRealtors}</span>
        </Card>
        <Card className="p-4">
          <span className="flex items-center gap-2 text-xs font-bold text-slate-500">
            <Shield className="w-4 h-4 text-[#0B1F3A]" />
            Staff members
          </span>
          <span className="mt-2 block text-2xl font-extrabold text-slate-950 tabular-nums">{counts.staff}</span>
        </Card>
        <Card className="p-4">
          <span className="flex items-center gap-2 text-xs font-bold text-slate-500">
            <MailPlus className="w-4 h-4 text-[#9A6B16]" />
            Pending invites
          </span>
          <span className="mt-2 block text-2xl font-extrabold text-slate-950 tabular-nums">{invites.length}</span>
        </Card>
      </div>

      {/* Allow Email Form Card */}
      <Card className="p-5 sm:p-6">
        <h3 className="flex items-center gap-2 text-sm sm:text-base font-extrabold text-slate-950">
          <span className="grid place-items-center w-8 h-8 rounded-lg bg-[#EFF6FF] text-[#1E40AF]">
            <MailPlus className="w-4 h-4" />
          </span>
          Allow access by email
        </h3>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const data = new FormData(form);
            const email = String(data.get('email'));
            run(async () => {
              const result = await invite({ email, role: String(data.get('role')) as 'staff' | 'realtor' });
              form.reset();
              return result.granted ? `Access granted to ${email}.` : `${email} is allowed. Access starts when they sign in.`;
            });
          }}
          className="mt-4 grid grid-cols-1 sm:grid-cols-[1fr_180px_auto] gap-3"
        >
          <input
            name="email"
            aria-label="Email address to allow"
            required
            type="email"
            placeholder="person@company.com"
            className={`${inputClass} min-w-0`}
          />
          <select name="role" aria-label="Role" defaultValue="realtor" className={`${inputClass} cursor-pointer`}>
            <option value="realtor">Realtor</option>
            {me.isDeveloper && <option value="staff">Staff member</option>}
          </select>
          <button
            type="submit"
            disabled={busy}
            className="min-h-11 px-5 rounded-xl bg-[#0B1F3A] text-white text-sm font-bold hover:bg-[#1E40AF] transition-colors disabled:opacity-50 cursor-pointer"
          >
            Allow access
          </button>
        </form>

        {invites.length > 0 && (
          <div className="mt-5 pt-4 border-t border-slate-100">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">Allowed emails awaiting first sign-in</h4>
            <ul className="mt-2.5 divide-y divide-slate-100">
              {invites.map((item) => (
                <li key={item._id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-slate-900 truncate">{item.email}</span>
                    <Pill tone={item.role === 'staff' ? 'blue' : 'gold'}>{item.role}</Pill>
                  </span>
                  {(item.role !== 'staff' || me.isDeveloper) && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          await cancelInvite({ inviteId: item._id });
                          return 'Invitation cancelled.';
                        })
                      }
                      className="min-h-9 px-3 rounded-lg text-xs font-bold text-rose-700 hover:bg-rose-50 cursor-pointer shrink-0"
                    >
                      Cancel
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <Notice message={message} />

      {/* Accounts Directory Card */}
      <Card className="overflow-hidden">
        <div className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100">
          <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Account type">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={roleFilter === tab.id}
                onClick={() => setRoleFilter(tab.id)}
                className={`min-h-9 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  roleFilter === tab.id ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label} ({tab.count})
              </button>
            ))}
          </div>
          <div className="md:w-72">
            <SearchBox value={search} onChange={setSearch} placeholder="Search name, email or agency" />
          </div>
        </div>

        {users === undefined ? (
          <ListSkeleton label="Loading accounts…" />
        ) : shown.length === 0 ? (
          <EmptyState icon={Users} title="No accounts here" body="Accounts appear once people sign in with a verified email address." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {shown.map((user) => {
              const protectedAccount = user.isDeveloper || user._id === me._id || (user.role === 'staff' && !me.isDeveloper);
              const approved = user.approvalStatus === 'approved';
              return (
                <li key={user._id} className="p-4 sm:p-5 flex flex-col xl:flex-row xl:items-start justify-between gap-4 hover:bg-slate-50/50">
                  <div className="flex gap-3.5 min-w-0 flex-1">
                    <Avatar name={user.name || user.email} image={user.image} size={44} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-extrabold text-slate-950 truncate">{user.name || user.email}</p>
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                          {roleLabel(user)}
                        </span>
                        {accessPill(user)}
                      </div>
                      <p className="mt-0.5 text-sm text-slate-600 break-words">
                        {[user.email, user.agencyName, user.phone].filter(Boolean).join(' · ')}
                      </p>
                      {user.role === 'realtor' && approved && (
                        <PostLimitField
                          user={user}
                          busy={busy}
                          onSave={(limit) =>
                            run(async () => {
                              await setPostLimit({ userId: user._id, limit });
                              return 'Monthly limit saved.';
                            })
                          }
                        />
                      )}
                    </div>
                  </div>

                  {!protectedAccount && (
                    <div className="flex flex-wrap gap-2 xl:justify-end shrink-0 pl-0 sm:pl-14 xl:pl-0">
                      {me.isDeveloper && !(user.role === 'staff' && approved) && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => update(user._id, 'staff', 'approved')}
                          className="min-h-10 px-3.5 rounded-xl bg-[#1E40AF] text-white text-xs font-bold hover:bg-[#17358F] disabled:opacity-40 cursor-pointer"
                        >
                          Grant staff access
                        </button>
                      )}
                      {!(user.role === 'realtor' && approved) && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => update(user._id, 'realtor', 'approved')}
                          className="min-h-10 px-3.5 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 disabled:opacity-40 cursor-pointer"
                        >
                          Allow as realtor
                        </button>
                      )}
                      {user.role !== 'none' && user.approvalStatus !== 'suspended' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => update(user._id, user.role, 'suspended')}
                          className="min-h-10 px-3.5 rounded-xl border border-amber-400 bg-amber-50/50 text-amber-900 text-xs font-bold hover:bg-amber-50 disabled:opacity-40 cursor-pointer"
                        >
                          Suspend
                        </button>
                      )}
                      {user.role !== 'none' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => update(user._id, 'none', 'rejected')}
                          className="min-h-10 px-3.5 rounded-xl border border-rose-200 text-rose-700 text-xs font-bold hover:bg-rose-50 disabled:opacity-40 cursor-pointer"
                        >
                          Remove access
                        </button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
