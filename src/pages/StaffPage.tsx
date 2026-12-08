import React, { useEffect, useState } from 'react';
import { useAuthActions } from '@convex-dev/auth/react';
import { useConvexAuth, useMutation, useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { AuthScreen } from '../components/AuthScreen';
import { BrandLogo } from '../components/BrandLogo';
import { WhatsAppEnquiryLink } from '../components/WhatsAppEnquiryLink';
import { PortalLoading } from '../components/PortalLoading';
import { useAppState } from '../context/AppStateContext';
import { readableError } from '../lib/errors';
import { ChangePasswordForm, ProfileForm } from './portal/AccountForms';
import { PortalWorkspace } from './portal/PortalWorkspace';
import type { Me } from './portal/shared';

// Buyers, sellers, and realtors whose email has not been allowed yet.
function AccountScreen({ me, notice }: { me: Me; notice: string | null }) {
  const { signOut } = useAuthActions();
  const bootstrap = useMutation(api.roles.bootstrapFirstStaff);
  const { siteConfig } = useAppState();
  const [message, setMessage] = useState<string | null>(null);
  const blocked = me.approvalStatus === 'suspended' || me.approvalStatus === 'rejected';
  const office = siteConfig.contact.phoneNumbers[0];

  return (
    <main className="min-h-screen bg-[#F7F6F2] px-5 py-14">
      <div className="max-w-2xl mx-auto">
        <a href="/" aria-label="Return to website"><BrandLogo /></a>
        <div className="mt-12 border-t border-slate-300 pt-10">
          <h1 className="text-3xl font-extrabold tracking-tight">Your account</h1>
          <p className="mt-2 text-sm font-semibold text-slate-500">{me.email ?? 'Email verification pending'}</p>
          <p className="mt-4 text-slate-600 leading-relaxed">
            {blocked
              ? 'Listing access for this account is not active. Contact our office'
              : 'You can browse every property and send enquiries. Realtors who want to list properties should ask our office to allow this email'}
            {office && <> on <a href={office.href} className="font-bold text-[#1E40AF]">{office.display}</a></>}.
          </p>
          <div className="mt-6">
            <WhatsAppEnquiryLink intent="listing" details={{ name: me.name, email: me.email, phone: me.phone, agencyName: me.agencyName }}>
              Request listing access on WhatsApp
            </WhatsAppEnquiryLink>
          </div>
          <div className="mt-8"><ProfileForm me={me} compact /></div>
          {me.hasPassword && <ChangePasswordForm />}
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="/subscriptions" className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-sm font-bold">View listing subscriptions</a>
            <a href="/properties" className="px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-sm font-bold">Browse properties</a>
            {me.canBootstrap && (
              <button onClick={() => bootstrap({}).catch((error) => setMessage(readableError(error)))} className="px-4 py-2.5 rounded-lg bg-[#0B1F3A] text-white text-sm font-bold">
                Activate developer administrator
              </button>
            )}
            <button onClick={() => signOut()} className="px-4 py-2.5 text-sm font-bold text-slate-500">Sign out</button>
          </div>
          {(message ?? notice) && <p role="status" className="mt-4 text-sm text-slate-600">{message ?? notice}</p>}
        </div>
      </div>
    </main>
  );
}

function CompleteProfile({ me }: { me: Me }) {
  const { signOut } = useAuthActions();
  return (
    <main className="min-h-screen bg-[#F7F6F2] px-5 py-14">
      <div className="max-w-2xl mx-auto">
        <BrandLogo />
        <div className="mt-12 border-t border-slate-300 pt-10">
          <h1 className="text-3xl font-extrabold tracking-tight">Complete your profile</h1>
          <p className="mt-3 text-slate-600 leading-relaxed">
            {me.role === 'realtor'
              ? 'Your access is approved. Your name and agency appear on every property you post. Your phone number is seen only by our office.'
              : 'Add your name and phone number to open the workspace.'}
          </p>
          <div className="mt-8"><ProfileForm me={me} compact /></div>
          <button onClick={() => signOut()} className="mt-8 text-sm font-bold text-slate-500">Sign out</button>
        </div>
      </div>
    </main>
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
  if (!me) return <main className="min-h-screen grid place-items-center bg-[#F7F6F2] px-6"><div className="text-center max-w-md"><h1 className="text-2xl font-extrabold">We could not load your account</h1><p className="mt-3 text-slate-600">Your sign-in completed, but your profile is unavailable. Please sign out and try again.</p><button onClick={() => signOut()} className="mt-6 rounded-lg bg-[#1E40AF] px-5 py-3 text-white font-bold">Sign out</button></div></main>;
  if (me.canBootstrap && canClaim && !claimError) return <PortalLoading message="Opening your administrator workspace…" />;
  if (me.role === 'none' || me.approvalStatus !== 'approved') return <AccountScreen me={me} notice={claimError} />;
  if (me.role === 'realtor' && (!me.name || !me.phone || !me.agencyName)) return <CompleteProfile me={me} />;
  return <PortalWorkspace me={me} />;
};
