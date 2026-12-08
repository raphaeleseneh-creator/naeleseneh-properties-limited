import React, { useEffect } from 'react';
import { CheckCircle2, LoaderCircle, XCircle } from 'lucide-react';
import { useCompleteSignUpWithEmailPassword } from '@convex-dev/auth/methods/email-password/react';
import { api } from '../../convex/_generated/api';
import { BrandLogo } from '../components/BrandLogo';
import { useAppState } from '../context/AppStateContext';

export const VerifyEmailPage: React.FC = () => {
  const { navigate } = useAppState();
  const code = new URLSearchParams(window.location.search).get('code') ?? '';
  const state = useCompleteSignUpWithEmailPassword(api.auth, { emailCode: code });

  useEffect(() => {
    if (state.status !== 'complete') return;
    navigate('/account', { replace: true });
  }, [state.status, navigate]);

  return (
    <main className="min-h-screen bg-[#F7F6F2] px-5 grid place-items-center">
      <div className="w-full max-w-lg text-center">
        <div className="flex justify-center"><BrandLogo /></div>
        <div className="mt-10 border-t border-slate-300 pt-10">
          {state.status === 'loading' && <><LoaderCircle className="w-10 h-10 mx-auto text-[#1E40AF] animate-spin" /><h1 className="mt-5 text-2xl font-extrabold">Verifying your email</h1><p className="mt-2 text-slate-600">Keep this page open for a moment.</p></>}
          {state.status === 'complete' && <><CheckCircle2 className="w-10 h-10 mx-auto text-emerald-700" /><h1 className="mt-5 text-2xl font-extrabold">Email verified</h1><p className="mt-2 text-slate-600">Taking you to the property portal…</p></>}
          {state.status === 'error' && <><XCircle className="w-10 h-10 mx-auto text-rose-700" /><h1 className="mt-5 text-2xl font-extrabold">This link cannot be used</h1><p className="mt-2 text-slate-600">Open the latest verification email in the same browser where you registered.</p><a href="/account" className="mt-6 inline-flex px-5 py-3 rounded-lg bg-[#1E40AF] text-white text-sm font-bold">Return to portal</a></>}
        </div>
      </div>
    </main>
  );
};
