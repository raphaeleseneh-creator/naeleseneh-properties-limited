import React from 'react';

interface PageHeroProps {
  eyebrow: string;
  title: string;
  description?: React.ReactNode;
  children?: React.ReactNode;
  /** Leaves room underneath for a panel that overlaps the banner. */
  overlap?: boolean;
}

/** The navy banner at the top of each inner page. */
export const PageHero: React.FC<PageHeroProps> = ({ eyebrow, title, description, children, overlap = false }) => (
  <header className="relative isolate overflow-hidden bg-navy-900 text-white">
    <div
      className="absolute inset-0 -z-10 bg-[radial-gradient(60rem_30rem_at_85%_-10%,rgba(59,130,246,0.45),transparent_70%)]"
      aria-hidden="true"
    />
    <div className={`shell pt-10 sm:pt-14 lg:pt-16 ${overlap ? 'pb-20 sm:pb-24' : 'pb-10 sm:pb-14 lg:pb-16'}`}>
      <p className="eyebrow !text-blue-200">{eyebrow}</p>
      <h1 className="mt-3 max-w-3xl text-[clamp(1.875rem,1.2rem+3vw,3.25rem)] font-extrabold leading-[1.1] tracking-[-0.025em] text-balance">
        {title}
      </h1>
      {description && <p className="mt-4 max-w-2xl text-base sm:text-lg leading-relaxed text-blue-100">{description}</p>}
      {children && <div className="mt-6 flex flex-col sm:flex-row sm:flex-wrap gap-3">{children}</div>}
    </div>
  </header>
);
