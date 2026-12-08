import React, { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import {
  useSignInWithEmailPassword,
  useSignUpWithEmailPassword,
  useStartPasswordRecovery,
} from '@convex-dev/auth/methods/email-password/react';
import { useOauth, useSignInWithGoogle } from '@convex-dev/auth/methods/google/react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { readableError } from '../lib/errors';
import { BrandLogo } from './BrandLogo';

type Mode = 'signin' | 'signup' | 'forgot';

function GoogleMark() {
  return (
    <svg viewBox="0 0 18 18" className="w-4.5 h-4.5" aria-hidden="true">
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.91c1.7-1.57 2.69-3.88 2.69-6.62z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.81 5.96-2.18l-2.91-2.26c-.81.54-1.84.86-3.05.86-2.34 0-4.33-1.58-5.04-3.71H.96v2.33A9 9 0 0 0 9 18z" />
      <path fill="#FBBC05" d="M3.96 10.71a5.41 5.41 0 0 1 0-3.42V4.96H.96a9 9 0 0 0 0 8.08l3-2.33z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.96l3 2.33C4.67 5.16 6.66 3.58 9 3.58z" />
    </svg>
  );
}

export function AuthScreen() {
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const options = useQuery(api.users.signInOptions);
  const emailUsesGoogle = useMutation(api.users.emailUsesGoogle);
  const { signIn } = useSignInWithEmailPassword(api.auth);
  const { signUp } = useSignUpWithEmailPassword(api.auth);
  const { startPasswordRecovery } = useStartPasswordRecovery(api.auth);
  const { signIn: signInWithGoogle } = useSignInWithGoogle(api.auth);
  const { flowError } = useOauth();

  // Creating an account and resetting a password both depend on email delivery.
  const emailUnavailable = mode !== 'signin' && options?.email === false;
  const googleError = !flowError
    ? null
    : flowError.error === 'ACCESS_DENIED'
      ? 'Google sign-in was cancelled.'
      : flowError.error === 'OTHER_ERROR'
        ? readableError(flowError.cause)
        : 'Google sign-in expired. Please try again.';
  const shownError = error ?? googleError;

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
  };

  const handleGoogle = async () => {
    setError(null);
    setPending(true);
    try {
      const result = await signInWithGoogle({ redirectTo: `${window.location.origin}/account` });
      if (result.status === 'error') {
        setError('Google sign-in could not start. Please try again.');
        setPending(false);
      }
    } catch (cause) {
      setError(readableError(cause));
      setPending(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setPending(true);
    const address = email.trim();
    try {
      if (mode === 'signin') {
        const result = await signIn({ email: address, password });
        if (result.status === 'error') setError(readableError(result.userError));
      } else if (await emailUsesGoogle({ email: address })) {
        setError('This email already signs in with Google. Choose Continue with Google.');
      } else {
        const result = mode === 'signup'
          ? await signUp({ email: address, password })
          : await startPasswordRecovery({ email: address });
        if (result.success) setSentTo(address);
        else setError(readableError(result.userError));
      }
    } catch (cause) {
      setError(readableError(cause));
    } finally {
      setPending(false);
    }
  };

  const heading = sentTo
    ? 'Check your inbox'
    : mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create your account' : 'Reset your password';

  return (
    <main className="min-h-screen bg-[#071426] text-white grid lg:grid-cols-[1.1fr_0.9fr]">
      <section className="hidden lg:flex relative overflow-hidden min-h-screen p-12 xl:p-16 flex-col justify-between">
        <div className="absolute inset-0 opacity-25 bg-[radial-gradient(circle_at_20%_20%,#315ca8_0,transparent_38%),radial-gradient(circle_at_80%_75%,#c99c48_0,transparent_30%)]" />
        <div className="relative"><BrandLogo inverted /></div>
        <div className="relative max-w-xl">
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#D6B265]">Your property account</p>
          <h1 className="mt-5 text-5xl xl:text-6xl font-extrabold tracking-[-0.045em] leading-[1.02]">
            Buy, sell,<br />rent and list.
          </h1>
          <p className="mt-6 text-lg text-slate-300 leading-relaxed max-w-lg">
            One account for buyers, sellers, realtors and the Naeleseneh team.
          </p>
        </div>
        <p className="relative text-sm text-slate-400">Realtor and staff tools open once the office allows your email.</p>
      </section>

      <section className="bg-slate-50 text-slate-950 min-h-screen flex items-center px-4 py-10 sm:px-10 lg:px-14">
        <div className="w-full max-w-md mx-auto rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_12px_32px_-16px_rgba(15,23,42,0.12)]">
          <div className="lg:hidden mb-8"><BrandLogo /></div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950">{heading}</h2>

          {sentTo ? (
            <>
              <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                We sent a link to {sentTo}. Open it in this same browser to
                {mode === 'forgot' ? ' choose a new password.' : ' finish creating your account.'} Check spam too.
              </p>
              <button type="button" onClick={() => setSentTo(null)} className="mt-6 min-h-11 text-sm font-bold text-[#1E40AF]">
                Use a different email
              </button>
            </>
          ) : (
            <>
              {mode !== 'forgot' && (
                <>
                  <button type="button" onClick={handleGoogle} disabled={pending || !options?.google}
                    className="mt-8 w-full h-12 rounded-xl border border-slate-300 bg-white text-sm font-bold inline-flex items-center justify-center gap-3 hover:border-[#1E40AF] disabled:opacity-60">
                    <GoogleMark />{pending ? 'Connecting…' : 'Continue with Google'}
                  </button>
                  {options && !options.google && <p className="mt-2 text-xs text-slate-500">Google sign-in is still being set up.</p>}
                  <p className="mt-6 text-center text-xs font-bold uppercase tracking-wider text-slate-500">or use any email</p>
                </>
              )}
              <form onSubmit={handleSubmit} className="mt-5 space-y-5">
                <label className="block">
                  <span className="text-sm font-bold text-slate-700">Email address</span>
                  <input type="email" required autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)}
                    className="mt-2 w-full h-12 rounded-xl border border-slate-300 bg-white px-4 text-sm outline-none focus:border-[#1E40AF]" />
                </label>
                {mode !== 'forgot' && (
                  <label className="block">
                    <span className="text-sm font-bold text-slate-700">Password</span>
                    <input type="password" required minLength={8} autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} value={password} onChange={(event) => setPassword(event.target.value)}
                      className="mt-2 w-full h-12 rounded-xl border border-slate-300 bg-white px-4 text-sm outline-none focus:border-[#1E40AF]" />
                  </label>
                )}
                {emailUnavailable && <p className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-900">Account emails are not switched on yet. Please use Continue with Google.</p>}
                {shownError && <p role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-800">{shownError}</p>}
                <button disabled={pending || emailUnavailable} className="w-full h-12 rounded-xl bg-[#1E40AF] text-white text-sm font-bold hover:bg-[#17358F] disabled:opacity-60">
                  {pending ? 'Please wait…' : mode === 'signin' ? 'Sign in' : mode === 'signup' ? 'Create account' : 'Email me a reset link'}
                </button>
              </form>
              <div className="mt-3 flex flex-wrap justify-between gap-x-3 text-sm font-semibold text-slate-600">
                <button type="button" onClick={() => switchMode(mode === 'signin' ? 'signup' : 'signin')} className="min-h-11 hover:text-[#1E40AF]">
                  {mode === 'signin' ? 'New here? Create an account' : 'Back to sign in'}
                </button>
                {mode === 'signin' && (
                  <button type="button" onClick={() => switchMode('forgot')} className="min-h-11 hover:text-[#1E40AF]">Forgot password?</button>
                )}
              </div>
            </>
          )}

          <a href="/" className="mt-6 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-500 hover:text-slate-900">
            Return to website <ChevronRight className="w-4 h-4" />
          </a>
        </div>
      </section>
    </main>
  );
}
