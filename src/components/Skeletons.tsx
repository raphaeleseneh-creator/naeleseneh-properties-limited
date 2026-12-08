import React from 'react';

const block = 'rounded-lg bg-slate-200/80 motion-safe:animate-pulse';

function PropertyCardSkeleton() {
  return (
    <div className="border border-slate-200 rounded-2xl overflow-hidden bg-white" aria-hidden="true">
      <div className="aspect-[4/3] bg-slate-100 motion-safe:animate-pulse" />
      <div className="p-5 space-y-3">
        <div className={`${block} h-3 w-1/2`} />
        <div className={`${block} h-5 w-4/5`} />
        <div className={`${block} h-3 w-2/3`} />
        <div className={`${block} h-11 w-full`} />
      </div>
    </div>
  );
}

/** Holds the place of property cards while they load, so nothing jumps. */
export function PropertyGridSkeleton({ count = 3, className = '' }: { count?: number; className?: string }) {
  return (
    <div role="status" aria-busy="true" className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-6 ${className}`}>
      <span className="sr-only">Loading properties…</span>
      {Array.from({ length: count }, (_, index) => <PropertyCardSkeleton key={index} />)}
    </div>
  );
}

/** Shown while a page's code loads; the header and footer stay in place. */
export function PageSkeleton() {
  return (
    <main role="status" aria-busy="true" className="max-w-7xl mx-auto min-h-screen px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <span className="sr-only">Loading page…</span>
      <div className="max-w-3xl space-y-4" aria-hidden="true">
        <div className={`${block} h-3 w-32`} />
        <div className={`${block} h-9 w-4/5`} />
        <div className={`${block} h-4 w-full`} />
        <div className={`${block} h-4 w-2/3`} />
      </div>
      <div className={`${block} mt-10 h-72 w-full`} aria-hidden="true" />
    </main>
  );
}
