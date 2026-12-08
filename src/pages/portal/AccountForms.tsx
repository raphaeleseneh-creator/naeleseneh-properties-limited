import React, { useState } from 'react';
import { useMutation } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import { readableError } from '../../lib/errors';
import { inputClass, labelClass, type Me } from './shared';

export function ProfileForm({ me, compact = false }: { me: Me; compact?: boolean }) {
  const updateProfile = useMutation(api.roles.updateProfile);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const isRealtor = me.role === 'realtor';

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setMessage(null);
    const data = new FormData(event.currentTarget);
    try {
      await updateProfile({
        name: String(data.get('name') ?? ''),
        phone: String(data.get('phone') ?? ''),
        agencyName: String(data.get('agencyName') ?? '') || undefined,
      });
      setMessage('Profile saved');
    } catch (error) {
      setMessage(readableError(error));
    } finally {
      setPending(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className={compact ? 'space-y-4' : 'max-w-2xl space-y-5'}>
      <div className="grid sm:grid-cols-2 gap-4">
        <label className="block">
          <span className={labelClass}>Full name</span>
          <input name="name" required defaultValue={me.name ?? ''} className={`mt-1.5 ${inputClass}`} />
        </label>
        <label className="block">
          <span className={labelClass}>Phone</span>
          <input name="phone" required defaultValue={me.phone ?? ''} className={`mt-1.5 ${inputClass}`} />
        </label>
      </div>
      <label className="block">
        <span className={labelClass}>Company or agency</span>
        <input name="agencyName" required={isRealtor} defaultValue={me.agencyName ?? ''} placeholder={isRealtor ? 'Your agency or business name' : 'Optional'} className={`mt-1.5 ${inputClass}`} />
      </label>
      {message && <p role="status" className="text-sm text-slate-600">{message}</p>}
      <button disabled={pending} className="h-11 px-5 rounded-xl bg-[#1E40AF] text-white text-sm font-bold hover:bg-[#17358F] disabled:opacity-60">
        {pending ? 'Saving…' : 'Save profile'}
      </button>
    </form>
  );
}

export function ChangePasswordForm() {
  const changePassword = useMutation(api.auth.changePassword);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  return (
    <section className="mt-10 pt-8 border-t border-slate-200 max-w-2xl">
      <h3 className="text-lg font-extrabold">Change password</h3>
      <p className="mt-1 text-sm text-slate-500">Enter your current password and choose a new one with at least 8 characters. Other signed-in sessions will be signed out.</p>
      <form className="mt-5 space-y-4" onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);
        const currentPassword = String(data.get('currentPassword'));
        const newPassword = String(data.get('newPassword'));
        setMessage(null);
        if (newPassword !== data.get('confirmPassword')) { setMessage('The new passwords do not match.'); return; }
        if (newPassword === currentPassword) { setMessage('Choose a different password from your current password.'); return; }
        setPending(true);
        try {
          const result = await changePassword({ currentPassword, newPassword, signOutOtherSessions: true });
          if (!result.success) { setMessage(readableError(result.userError)); return; }
          form.reset();
          setMessage('Password changed successfully. Use your new password next time you sign in.');
        } catch (error) {
          setMessage(readableError(error));
        } finally {
          setPending(false);
        }
      }}>
        {[
          { name: 'currentPassword', label: 'Current password', autoComplete: 'current-password' },
          { name: 'newPassword', label: 'New password', autoComplete: 'new-password' },
          { name: 'confirmPassword', label: 'Confirm new password', autoComplete: 'new-password' },
        ].map((field) => (
          <label key={field.name} className="block">
            <span className={labelClass}>{field.label}</span>
            <input name={field.name} type="password" autoComplete={field.autoComplete} required minLength={8} className={`mt-1.5 ${inputClass}`} />
          </label>
        ))}
        {message && <p role="status" className="text-sm text-slate-700">{message}</p>}
        <button disabled={pending} className="h-11 px-5 rounded-xl bg-[#1E40AF] text-white text-sm font-bold hover:bg-[#17358F] disabled:opacity-50">{pending ? 'Updating…' : 'Change password'}</button>
      </form>
    </section>
  );
}
