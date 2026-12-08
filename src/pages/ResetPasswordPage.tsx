import React, { useEffect, useState } from 'react';
import { useCompletePasswordRecovery } from '@convex-dev/auth/methods/email-password/react';
import { api } from '../../convex/_generated/api';
import { BrandLogo } from '../components/BrandLogo';
import { readableError } from '../lib/errors';
import { useAppState } from '../context/AppStateContext';

export const ResetPasswordPage: React.FC = () => {
  const { navigate } = useAppState();
  const code = new URLSearchParams(window.location.search).get('code') ?? '';
  const state = useCompletePasswordRecovery(api.auth, { emailCode: code });
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (state.status !== 'complete') return;
    navigate('/account', { replace: true });
  }, [state.status, navigate]);

  return (
    <main className="min-h-screen bg-[#F7F6F2] px-5 grid place-items-center">
      <div className="w-full max-w-md">
        <div className="flex justify-center"><BrandLogo /></div>
        <div className="mt-10 border-t border-slate-300 pt-10">
          {state.status === 'loading' && <p className="text-center text-slate-600">Checking your link…</p>}
          {state.status === 'complete' && <p className="text-center font-bold">Password changed. Opening your account…</p>}
          {state.status === 'error' && (
            <div className="text-center">
              <h1 className="text-2xl font-extrabold">This link cannot be used</h1>
              <p className="mt-2 text-slate-600">Request a new one and open it in the same browser. Links expire after 10 minutes.</p>
              <a href="/account" className="mt-6 inline-flex px-5 py-3 rounded-lg bg-[#1E40AF] text-white text-sm font-bold">Return to sign in</a>
            </div>
          )}
          {state.status === 'ready' && (
            <form className="space-y-4" onSubmit={async (event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              const newPassword = String(data.get('newPassword'));
              setMessage(null);
              if (newPassword !== data.get('confirmPassword')) { setMessage('The passwords do not match.'); return; }
              const result = await state.completePasswordRecovery({ newPassword });
              if (result.status === 'error') setMessage(readableError(result.userError));
            }}>
              <h1 className="text-2xl font-extrabold">Choose a new password</h1>
              {[
                { name: 'newPassword', label: 'New password' },
                { name: 'confirmPassword', label: 'Confirm new password' },
              ].map((field) => (
                <label key={field.name} className="block">
                  <span className="text-sm font-bold text-slate-700">{field.label}</span>
                  <input name={field.name} type="password" autoComplete="new-password" required minLength={8} className="mt-2 w-full h-12 rounded-xl border border-slate-300 bg-white px-4 text-sm" />
                </label>
              ))}
              {message && <p role="alert" className="text-sm text-rose-800">{message}</p>}
              <button disabled={state.pending} className="w-full h-12 rounded-xl bg-[#1E40AF] text-white text-sm font-bold disabled:opacity-60">Save password</button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
};
