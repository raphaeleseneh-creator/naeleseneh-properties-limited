import React, { useState } from 'react';
import { useMutation } from 'convex/react';
import { api } from '../../../convex/_generated/api';
import { readableError } from '../../lib/errors';
import { Notice, inputClass, labelClass, type Me } from './shared';

export function ProfileForm({ me, compact = false }: { me: Me; compact?: boolean }) {
  const updateProfile = useMutation(api.roles.updateProfile);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, setPending] = useState(false);
  const isRealtor = me.role === 'realtor';

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setFeedback(null);
    const data = new FormData(event.currentTarget);
    try {
      await updateProfile({
        name: String(data.get('name') ?? ''),
        phone: String(data.get('phone') ?? ''),
        agencyName: String(data.get('agencyName') ?? '') || undefined,
      });
      setFeedback({ text: 'Profile saved', error: false });
    } catch (error) {
      setFeedback({ text: readableError(error), error: true });
    } finally {
      setPending(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className={compact ? 'space-y-4' : 'max-w-2xl space-y-5'}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="block">
          <span className={labelClass}>Full name</span>
          <input name="name" required defaultValue={me.name ?? ''} placeholder="Your full name" className={`mt-1.5 ${inputClass}`} />
        </label>
        <label className="block">
          <span className={labelClass}>Phone number</span>
          <input name="phone" required defaultValue={me.phone ?? ''} placeholder="e.g. 0803 000 0000" className={`mt-1.5 ${inputClass}`} />
        </label>
      </div>
      <label className="block">
        <span className={labelClass}>Company or agency</span>
        <input
          name="agencyName"
          required={isRealtor}
          defaultValue={me.agencyName ?? ''}
          placeholder={isRealtor ? 'Your agency or business name' : 'Optional'}
          className={`mt-1.5 ${inputClass}`}
        />
      </label>
      <Notice message={feedback} />
      <button
        type="submit"
        disabled={pending}
        className="min-h-11 px-5 rounded-xl bg-[#1E40AF] text-white text-sm font-bold hover:bg-[#17358F] disabled:opacity-60 transition-colors cursor-pointer"
      >
        {pending ? 'Saving…' : 'Save profile'}
      </button>
    </form>
  );
}

export function ChangePasswordForm() {
  const changePassword = useMutation(api.auth.changePassword);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error: boolean } | null>(null);

  return (
    <section className="mt-10 pt-8 border-t border-slate-200 max-w-2xl">
      <h3 className="text-base sm:text-lg font-extrabold text-slate-950">Change password</h3>
      <p className="mt-1 text-sm text-slate-600">
        Enter your current password and choose a new one with at least 8 characters. Other signed-in sessions will be signed out.
      </p>
      <form
        className="mt-5 space-y-4"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const data = new FormData(form);
          const currentPassword = String(data.get('currentPassword'));
          const newPassword = String(data.get('newPassword'));
          setFeedback(null);
          if (newPassword !== data.get('confirmPassword')) {
            setFeedback({ text: 'The new passwords do not match.', error: true });
            return;
          }
          if (newPassword === currentPassword) {
            setFeedback({ text: 'Choose a different password from your current password.', error: true });
            return;
          }
          setPending(true);
          try {
            const result = await changePassword({ currentPassword, newPassword, signOutOtherSessions: true });
            if (!result.success) {
              setFeedback({ text: readableError(result.userError), error: true });
              return;
            }
            form.reset();
            setFeedback({ text: 'Password changed successfully. Use your new password next time you sign in.', error: false });
          } catch (error) {
            setFeedback({ text: readableError(error), error: true });
          } finally {
            setPending(false);
          }
        }}
      >
        <label className="block">
          <span className={labelClass}>Current password</span>
          <input name="currentPassword" type="password" autoComplete="current-password" required minLength={8} className={`mt-1.5 ${inputClass}`} />
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block">
            <span className={labelClass}>New password</span>
            <input name="newPassword" type="password" autoComplete="new-password" required minLength={8} className={`mt-1.5 ${inputClass}`} />
          </label>
          <label className="block">
            <span className={labelClass}>Confirm new password</span>
            <input name="confirmPassword" type="password" autoComplete="new-password" required minLength={8} className={`mt-1.5 ${inputClass}`} />
          </label>
        </div>
        <Notice message={feedback} />
        <button
          type="submit"
          disabled={pending}
          className="min-h-11 px-5 rounded-xl bg-[#1E40AF] text-white text-sm font-bold hover:bg-[#17358F] disabled:opacity-50 transition-colors cursor-pointer"
        >
          {pending ? 'Updating…' : 'Change password'}
        </button>
      </form>
    </section>
  );
}
