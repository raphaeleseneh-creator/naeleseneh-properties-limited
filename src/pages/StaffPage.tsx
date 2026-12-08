import React, { useEffect, useState } from 'react';
import { ArrowLeft, Building2, CreditCard, LogOut, ShieldAlert } from 'lucide-react';
import { useAuthActions } from '@convex-dev/auth/react';
import { useConvexAuth, useMutation, useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { AuthScreen } from '../components/AuthScreen';
import { BrandLogo } from '../components/BrandLogo';
import { PortalLoading } from '../components/PortalLoading';
import { WhatsAppEnquiryLink } from '../components/WhatsAppEnquiryLink';
import { useAppState } from '../context/AppStateContext';
import { readableError } from '../lib/errors';
import { ChangePasswordForm, ProfileForm } from './portal/AccountForms';
import { PortalWorkspace } from './portal/PortalWorkspace';
import { Avatar, Card, Notice, Pill, type Me } from './portal/shared';

function AccountShell({
  eyebrow,
  title,
  subtitle,
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <main className="min-h-screen bg-slate-50 text-slate-950 pb-16">
      <header className="relative isolate overflow-hidden bg-[#0B1F3A] text-white">
        <div
          className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(50rem_25rem_at_85%_-10%,rgba(59,130,246,0.42),transparent_70%)]"
          aria-hidden="true"
        />
        <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-8 pb-16 sm:pb-20">
          <div className="flex items-center justify-between gap-4">
            <a href="/" aria-label="Return to website" className="rounded-lg focus-visible:outline-white">
              <BrandLogo inverted />
            </a>
            <a
              href="/"
              className="inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-xl border border-white/25 text-xs font-bold text-white hover:bg-white/10 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Website
            </a>
          </div>
          <p className="mt-8 text-xs font-bold uppercase tracking-[0.14em] text-[#D6B265]">{eyebrow}</p>
          <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-white">{title}</h1>
          {subtitle && <div className="mt-2 text-sm sm:text-base text-blue-100 max-w-2xl leading-relaxed">{subtitle}</div>}
        </div>
      </header>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 -mt-8 sm:-mt-10 space-y-5 relative z-10">{children}</div>
    </main>
  );
}

// Buyers, sellers, and realtors whose email has not been allowed yet.
function AccountScreen({ me, notice }: { me: Me; notice: string | null }) {
  const { signOut } = useAuthActions();
  const bootstrap = useMutation(api.roles.bootstrapFirstStaff);
  const { siteConfig } = useAppState();
  const [message, setMessage] = useState<string | null>(null);
  const blocked = me.approvalStatus === 'suspended' || me.approvalStatus === 'rejected';
  const office = siteConfig.contact.phoneNumbers[0];

  return (
    <AccountShell
      eyebrow="Member account"
      title="Your account"
      subtitle={
        <>
          {blocked
            ? 'Listing access for this account is not active. Contact our office'
            : 'You can browse every property and send enquiries. Realtors who want to list properties should ask our office to allow this email'}
          {office && (
            <>
              {' '}
              on{' '}
              <a href={office.href} className="font-bold text-white underline">
                {office.display}
              </a>
            </>
          )}
          .
        </>
      }
    >
      <Card className="p-5 sm:p-7 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-100">
          <div className="flex items-center gap-3.5 min-w-0">
            <Avatar name={me.name || me.email} image={me.image} size={48} />
            <div className="min-w-0">
              <p className="font-extrabold text-slate-950 truncate">{me.name || 'Account holder'}</p>
              <p className="text-sm text-slate-500 truncate">{me.email ?? 'Email verification pending'}</p>
            </div>
          </div>
          <Pill tone={blocked ? 'rose' : 'slate'}>{blocked ? 'Listing access inactive' : 'Buyer & enquiry access'}</Pill>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <WhatsAppEnquiryLink intent="listing" details={{ name: me.name, email: me.email, phone: me.phone, agencyName: me.agencyName }}>
            Request listing access on WhatsApp
          </WhatsAppEnquiryLink>
          <a
            href="/subscriptions"
            className="inline-flex items-center gap-2 min-h-11 px-4 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-800 hover:border-[#1E40AF] hover:text-[#1E40AF] transition-colors"
          >
            <CreditCard className="w-4 h-4" />
            View listing subscriptions
          </a>
          <a
            href="/properties"
            className="inline-flex items-center gap-2 min-h-11 px-4 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-800 hover:border-[#1E40AF] hover:text-[#1E40AF] transition-colors"
          >
            <Building2 className="w-4 h-4" />
            Browse properties
          </a>
        </div>

        <div className="pt-4 border-t border-slate-100">
          <h2 className="text-base font-extrabold text-slate-950 mb-4">Your contact details</h2>
          <ProfileForm me={me} compact />
          {me.hasPassword && <ChangePasswordForm />}
        </div>

        {(message ?? notice) && <Notice message={{ text: (message ?? notice)!, error: Boolean(message || notice) }} />}

        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          {me.canBootstrap ? (
            <button
              type="button"
              onClick={() => bootstrap({}).catch((error) => setMessage(readableError(error)))}
              className="min-h-11 px-4 rounded-xl bg-[#0B1F3A] text-white text-sm font-bold hover:bg-[#1E40AF] transition-colors cursor-pointer"
            >
              Activate developer administrator
            </button>
          ) : (
            <span className="text-xs text-slate-500">Signed in with {me.email}</span>
          )}
          <button
            type="button"
            onClick={() => signOut()}
            className="inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-xl text-sm font-bold text-rose-700 hover:bg-rose-50 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </div>
      </Card>
    </AccountShell>
  );
}

function CompleteProfile({ me }: { me: Me }) {
  const { signOut } = useAuthActions();
  return (
    <AccountShell
      eyebrow="Workspace onboarding"
      title="Complete your profile"
      subtitle={
        me.role === 'realtor'
          ? 'Your access is approved. Your name and agency appear on every property you post, while your phone number remains private to our office.'
          : 'Add your name and phone number to open the workspace.'
      }
    >
      <Card className="p-5 sm:p-7 space-y-6">
        <ProfileForm me={me} compact />
        <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
          <span className="text-xs text-slate-500">Signed in as {me.email}</span>
          <button
            type="button"
            onClick={() => signOut()}
            className="inline-flex items-center gap-1.5 min-h-10 px-3.5 rounded-xl text-sm font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign out
          </button>
        </div>
      </Card>
    </AccountShell>
  );
}

export const StaffPage: React.FC = () => {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const { signOut } = useAuthActions();
  const { pathname, navigate } = useAppState();
  const me = useQuery(api.roles.me, isAuthenticated ? {} : 'skip');
  const claimInvite = useMutation(api.roles.claimInvite);
  const bootstrap = useMutation(api.roles.bootstrapFirstStaff);
  const [claimError, setClaimError] = useState<string | null>(null);
  const canClaim = Boolean(me && me.emailVerified && me.role === 'none' && me.approvalStatus === 'pending');

  // An email the office has already allowed gets its access on sign-in.
  useEffect(() => {
    if (!canClaim) return;
    const activate = me?.canBootstrap ? bootstrap : claimInvite;
    activate({}).catch((error) => setClaimError(readableError(error)));
  }, [canClaim, me?._id, me?.canBootstrap, bootstrap, claimInvite]);

  useEffect(() => {
    if (isAuthenticated && me && me.role !== 'none' && me.approvalStatus === 'approved' && pathname === '/account') {
      navigate('/staff', { replace: true, scrollTop: false });
    }
  }, [isAuthenticated, me?.role, me?.approvalStatus, pathname, navigate]);

  if (isLoading || (isAuthenticated && me === undefined)) return <PortalLoading />;
  if (!isAuthenticated) return <AuthScreen />;
  if (!me) {
    return (
      <main className="min-h-screen grid place-items-center bg-slate-50 px-6">
        <Card className="p-7 text-center max-w-md">
          <span className="mx-auto grid place-items-center w-12 h-12 rounded-2xl bg-rose-50 text-rose-700">
            <ShieldAlert className="w-6 h-6" />
          </span>
          <h1 className="mt-4 text-2xl font-extrabold text-slate-950">We could not load your account</h1>
          <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
            Your sign-in completed, but your profile is unavailable right now. Please sign out and try again.
          </p>
          <button
            type="button"
            onClick={() => signOut()}
            className="mt-6 min-h-11 rounded-xl bg-[#1E40AF] px-5 py-3 text-sm text-white font-bold hover:bg-[#17358F] cursor-pointer"
          >
            Sign out
          </button>
        </Card>
      </main>
    );
  }
  if (me.canBootstrap && canClaim && !claimError) return <PortalLoading message="Opening your administrator workspace…" />;
  if (me.role === 'none' || me.approvalStatus !== 'approved') return <AccountScreen me={me} notice={claimError} />;
  if (me.role === 'realtor' && (!me.name || !me.phone || !me.agencyName)) return <CompleteProfile me={me} />;
  return <PortalWorkspace me={me} />;
};
