import React, { useMemo, useState } from 'react';
import { MailPlus, Users } from 'lucide-react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import type { Id } from '../../../convex/_generated/dataModel';
import { Avatar, Card, EmptyState, Notice, Pill, SearchBox, inputClass, useRunner, type Account, type Me } from './shared';

type RoleFilter = 'all' | 'staff' | 'realtor' | 'none';

function roleLabel(user: Account) {
  if (user.isDeveloper) return 'Developer administrator';
  if (user.role === 'staff') return 'Staff';
  if (user.role === 'realtor') return 'Realtor';
  return 'Member';
}

function accessPill(user: Account) {
  if (user.role === 'none') return user.approvalStatus === 'rejected' ? <Pill tone="rose">Access removed</Pill> : <Pill tone="slate">Browsing only</Pill>;
  if (user.approvalStatus === 'approved') return <Pill tone="green">Active</Pill>;
  if (user.approvalStatus === 'suspended') return <Pill tone="amber">Suspended</Pill>;
  return <Pill tone="slate">{user.approvalStatus}</Pill>;
}

function PostLimitField({ user, onSave, busy }: { user: Account; onSave: (limit: number | null) => void; busy: boolean }) {
  return (
    <form className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-600" onSubmit={(event) => {
      event.preventDefault();
      const value = String(new FormData(event.currentTarget).get('limit') ?? '').trim();
      onSave(value === '' ? null : Number(value));
    }}>
      <label className="flex items-center gap-2">Posts per month
        <input name="limit" type="number" min="0" max="1000" step="1" defaultValue={user.monthlyPostLimit ?? ''} placeholder="No limit" className="w-24 h-8 rounded-lg border border-[#DCDFEA] px-2" />
      </label>
      <button disabled={busy} className="h-8 px-3 rounded-lg border border-[#DCDFEA] bg-white font-bold disabled:opacity-50">Save limit</button>
      <span className="text-slate-400">{user.postsThisMonth} posted this month</span>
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

  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (users ?? []).filter((user) =>
      (roleFilter === 'all' || user.role === roleFilter) &&
      (!term || `${user.name ?? ''} ${user.email ?? ''} ${user.agencyName ?? ''} ${user.phone ?? ''}`.toLowerCase().includes(term)));
  }, [users, search, roleFilter]);

  const update = (userId: Id<'users'>, role: 'none' | 'realtor' | 'staff', approvalStatus: 'approved' | 'rejected' | 'suspended') =>
    run(async () => { await setAccess({ userId, role, approvalStatus }); return 'Account access updated.'; });

  const tabs: Array<{ id: RoleFilter; label: string }> = [
    { id: 'all', label: 'Everyone' },
    { id: 'staff', label: 'Staff' },
    { id: 'realtor', label: 'Realtors' },
    { id: 'none', label: 'Members' },
  ];

  return (
    <div className="p-4 sm:p-6 xl:p-8 space-y-5 max-w-5xl">
      <div>
        <h2 className="text-xl font-extrabold text-slate-950">{me.isDeveloper ? 'Staff & realtor access' : 'Realtor access'}</h2>
        <p className="mt-1 text-sm text-slate-500">Allow an email and the person gets access as soon as they sign in with it, using Google or a password. No invitation email is sent, so share the website's sign-in page with them.</p>
      </div>

      <Card className="p-5 sm:p-6">
        <h3 className="flex items-center gap-2 text-sm font-extrabold text-slate-900"><MailPlus className="w-4 h-4 text-[#1E40AF]" />Allow access</h3>
        <form onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          const email = String(data.get('email'));
          run(async () => {
            const result = await invite({ email, role: String(data.get('role')) as 'staff' | 'realtor' });
            form.reset();
            return result.granted ? `Access granted to ${email}.` : `${email} is allowed. Access starts when they sign in.`;
          });
        }} className="mt-4 flex flex-col sm:flex-row gap-3">
          <input name="email" aria-label="Email address to allow" required type="email" placeholder="person@company.com" className={`${inputClass} flex-1 min-w-0`} />
          <select name="role" aria-label="Role" defaultValue="realtor" className={`${inputClass} sm:w-44`}>
            <option value="realtor">Realtor</option>
            {me.isDeveloper && <option value="staff">Staff member</option>}
          </select>
          <button disabled={busy} className="h-11 px-5 rounded-xl bg-[#0B1F3A] text-white text-sm font-bold disabled:opacity-50">Allow access</button>
        </form>
        {invites.length > 0 && (
          <div className="mt-5 pt-4 border-t border-slate-100">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-400">Allowed, not signed in yet</h4>
            <ul className="mt-2 divide-y divide-slate-100">
              {invites.map((item) => (
                <li key={item._id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate"><span className="font-semibold">{item.email}</span> <span className="text-slate-400">· {item.role}</span></span>
                  {(item.role !== 'staff' || me.isDeveloper) && <button disabled={busy} onClick={() => run(async () => { await cancelInvite({ inviteId: item._id }); return 'Invitation cancelled.'; })} className="text-xs font-bold text-rose-700">Cancel</button>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <Notice message={message} />

      <Card>
        <div className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100">
          <div className="flex flex-wrap gap-1 rounded-xl bg-[#F1F3F9] p-1" role="tablist" aria-label="Account type">
            {tabs.map((tab) => (
              <button key={tab.id} role="tab" aria-selected={roleFilter === tab.id} onClick={() => setRoleFilter(tab.id)} className={`h-8 px-3 rounded-lg text-xs font-bold ${roleFilter === tab.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>{tab.label}</button>
            ))}
          </div>
          <div className="sm:w-64"><SearchBox value={search} onChange={setSearch} placeholder="Search people" /></div>
        </div>
        {users === undefined ? (
          <p className="p-6 text-sm text-slate-500">Loading accounts…</p>
        ) : shown.length === 0 ? (
          <EmptyState icon={Users} title="No accounts here" body="Accounts appear once people sign in with a verified email." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {shown.map((user) => {
              const protectedAccount = user.isDeveloper || user._id === me._id || (user.role === 'staff' && !me.isDeveloper);
              const approved = user.approvalStatus === 'approved';
              return (
                <li key={user._id} className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex gap-3 min-w-0">
                    <Avatar name={user.name || user.email} image={user.image} size={42} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-bold text-slate-900 truncate">{user.name || user.email}</p>
                        <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">{roleLabel(user)}</span>
                        {accessPill(user)}
                      </div>
                      <p className="text-sm text-slate-500 truncate">{[user.email, user.agencyName, user.phone].filter(Boolean).join(' · ')}</p>
                      {user.role === 'realtor' && approved && <PostLimitField user={user} busy={busy} onSave={(limit) => run(async () => { await setPostLimit({ userId: user._id, limit }); return 'Monthly limit saved.'; })} />}
                    </div>
                  </div>
                  {!protectedAccount && (
                    <div className="flex flex-wrap gap-2 lg:justify-end shrink-0">
                      {me.isDeveloper && !(user.role === 'staff' && approved) && <button disabled={busy} onClick={() => update(user._id, 'staff', 'approved')} className="h-9 px-3 rounded-lg bg-[#1E40AF] text-white text-xs font-bold disabled:opacity-40">Grant staff access</button>}
                      {!(user.role === 'realtor' && approved) && <button disabled={busy} onClick={() => update(user._id, 'realtor', 'approved')} className="h-9 px-3 rounded-lg bg-emerald-600 text-white text-xs font-bold disabled:opacity-40">Allow as realtor</button>}
                      {user.role !== 'none' && user.approvalStatus !== 'suspended' && <button disabled={busy} onClick={() => update(user._id, user.role, 'suspended')} className="h-9 px-3 rounded-lg border border-amber-400 text-amber-800 text-xs font-bold disabled:opacity-40">Suspend</button>}
                      {user.role !== 'none' && <button disabled={busy} onClick={() => update(user._id, 'none', 'rejected')} className="h-9 px-3 rounded-lg border border-rose-300 text-rose-700 text-xs font-bold disabled:opacity-40">Remove access</button>}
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
