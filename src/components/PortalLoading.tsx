import React, { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';

export function PortalLoading({ message = 'Opening your account…' }: { message?: string }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 12000);
    return () => window.clearTimeout(timer);
  }, []);
  return <main className="min-h-screen bg-[#071426] grid place-items-center text-white px-6">
    <div className="text-center max-w-sm" role="status" aria-live="polite">
      <ShieldCheck className="w-8 h-8 mx-auto text-[#D6B265] animate-pulse" aria-hidden="true" />
      <p className="mt-3 text-sm text-slate-300">{message}</p>
      {slow && <div className="mt-5">
        <p className="text-sm text-slate-300">The connection is taking longer than expected. Check your internet connection and try again.</p>
        <button type="button" onClick={() => window.location.reload()} className="mt-4 rounded-lg bg-white px-4 py-2 text-sm font-bold text-[#071426]">Try again</button>
      </div>}
    </div>
  </main>;
}
