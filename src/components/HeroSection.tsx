import React from 'react';
import { ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { MEDIA_ASSETS } from '../data/media';
import { BrandLogo } from './BrandLogo';
import { PRIMARY_NAV_ITEMS } from './NavLinks';
import { SiteHeader } from './SiteHeader';
import { SmartImage } from './SmartImage';
import { useAccountLabel } from '../hooks/useAccountLabel';

export const HeroSection: React.FC = () => {
  const { isAuthenticated, accountLabel, accountTitle } = useAccountLabel();
  const { navigate, pathname, search, siteConfig } = useAppState();

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(href);
  };

  const isNavItemActive = (href: string) => {
    const full = `${pathname}${search}`;
    if (href.includes('?')) return full === href;
    if (href === '/properties') return pathname === '/properties' && !search.includes('transaction=');
    return pathname === href;
  };

  return (
    <div className="bg-white">
      {/* Compact header on tablet & phone when sculpted links no longer fit comfortably */}
      <SiteHeader variant="hero-mobile-only" />

      <div className="max-w-[1440px] mx-auto px-3 pt-2.5 sm:px-5 sm:pt-4 lg:px-6 lg:pt-5">
        <section
          aria-label="Hero showcase"
          className="relative rounded-[24px] sm:rounded-[32px] lg:rounded-[34px] overflow-hidden min-h-[560px] sm:min-h-[580px] lg:min-h-[660px] xl:min-h-[700px] bg-navy-900 flex flex-col"
        >
          {/* Full-bleed right-weighted contemporary architectural photograph */}
          <div className="absolute inset-0 z-0">
            <SmartImage
              src={MEDIA_ASSETS.heroResidence}
              alt="Contemporary residence lit by warm late-afternoon sun"
              priority
              sizes="(max-width: 1440px) 100vw, 1400px"
              className="w-full h-full object-cover object-[72%_center] sm:object-[68%_center] lg:object-right"
            />
            {/* Navy shade keeps the white wording readable over the photo */}
            <div
              className="absolute inset-0 bg-gradient-to-b from-navy-950/85 via-navy-950/70 to-navy-950/80 md:bg-gradient-to-r md:from-navy-950/92 md:via-navy-950/60 md:to-navy-950/5"
              aria-hidden="true"
            />
          </div>

          {/* Sculpted curved desktop header integrated into top edge of hero */}
          <div className="hidden lg:block relative z-20 w-full">
            {/* Subtle recessed frosted channel behind center navigation */}
            <div
              className="absolute top-0 left-28 right-28 h-[62px] bg-white/92 backdrop-blur-md pointer-events-none"
              aria-hidden="true"
            />

            <div className="relative flex items-start justify-between">
              {/* Upper-left white cutout panel for logo */}
              <div className="relative z-10 bg-white pl-3 pr-7 pt-2 pb-4 rounded-br-[28px] shrink-0">
                <a
                  href="/"
                  onClick={(e) => handleNavClick(e, '/')}
                  className="inline-flex items-center rounded-lg focus-visible:outline-[#1E40AF]"
                  aria-label="Naeleseneh Properties Limited Home"
                >
                  <BrandLogo variant="header" />
                </a>

                {/* Concave curve joining bottom of logo panel to left edge of hero */}
                <svg
                  viewBox="0 0 28 28"
                  className="w-7 h-7 fill-white absolute left-0 -bottom-7 pointer-events-none"
                  aria-hidden="true"
                >
                  <path d="M 0 0 L 28 0 A 28 28 0 0 0 0 28 Z" />
                </svg>

                {/* Concave curve joining right edge of logo panel to recessed center bar */}
                <svg
                  viewBox="0 0 28 28"
                  className="w-7 h-7 fill-white absolute top-0 -right-7 pointer-events-none"
                  aria-hidden="true"
                >
                  <path d="M 0 0 L 28 0 A 28 28 0 0 0 0 28 Z" />
                </svg>
              </div>

              {/* Recessed center navigation links */}
              <nav
                aria-label="Primary navigation"
                className="relative z-10 h-[62px] flex items-center justify-center gap-4 xl:gap-6 px-4"
              >
                {PRIMARY_NAV_ITEMS.map((item) => {
                  const active = isNavItemActive(item.href);
                  return (
                    <a
                      key={item.href}
                      href={item.href}
                      onClick={(e) => handleNavClick(e, item.href)}
                      aria-current={active ? 'page' : undefined}
                      className={`inline-flex min-h-11 items-center text-sm font-medium whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                        active
                          ? 'text-[#1E40AF] font-semibold border-[#1E40AF]'
                          : 'text-slate-900 border-transparent hover:text-[#1E40AF] hover:border-[#1E40AF]/50'
                      }`}
                    >
                      {item.label}
                    </a>
                  );
                })}
              </nav>

              {/* Upper-right white cutout panel for Contact Us pill + circular arrow */}
              <div className="relative z-10 bg-white pl-7 pr-3 pt-2 pb-4 rounded-bl-[28px] shrink-0 flex items-center gap-4">
                <a
                  href="/account"
                  onClick={(e) => handleNavClick(e, '/account')}
                  title={isAuthenticated ? accountTitle : undefined}
                  aria-label={isAuthenticated ? accountTitle : 'Sign in'}
                  className="inline-flex min-h-11 items-center whitespace-nowrap text-sm font-semibold text-slate-700 hover:text-[#1E40AF]"
                >
                  <span className="max-w-28 xl:max-w-44 truncate">{isAuthenticated ? accountLabel : 'Sign in'}</span>
                </a>
                <a
                  href="/contact"
                  onClick={(e) => handleNavClick(e, '/contact')}
                  className="inline-flex items-center gap-1.5 group whitespace-nowrap shrink-0 rounded-full"
                >
                  <span className="px-5 py-2.5 rounded-full bg-[#1E40AF] text-white text-sm font-semibold group-hover:bg-[#17358F] transition-colors">
                    Contact Us
                  </span>
                  <span className="w-10 h-10 rounded-full bg-[#1E40AF] text-white inline-flex items-center justify-center group-hover:bg-[#17358F] transition-colors">
                    <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                  </span>
                </a>

                {/* Concave curve joining bottom of CTA panel to right edge of hero */}
                <svg
                  viewBox="0 0 28 28"
                  className="w-7 h-7 fill-white absolute right-0 -bottom-7 pointer-events-none"
                  aria-hidden="true"
                >
                  <path d="M 28 0 L 0 0 A 28 28 0 0 1 28 28 Z" />
                </svg>

                {/* Concave curve joining left edge of CTA panel to recessed center bar */}
                <svg
                  viewBox="0 0 28 28"
                  className="w-7 h-7 fill-white absolute top-0 -left-7 pointer-events-none"
                  aria-hidden="true"
                >
                  <path d="M 28 0 L 0 0 A 28 28 0 0 1 28 28 Z" />
                </svg>
              </div>
            </div>
          </div>

          {/* Headline and the two things visitors come to do */}
          <div className="relative z-10 flex-1 flex items-center px-5 pt-10 pb-24 sm:px-10 sm:pb-32 lg:px-16 lg:pt-6 lg:pb-36 text-white">
            <div className="max-w-2xl" id="main-content" tabIndex={-1}>
              <p className="flex items-center gap-3 text-xs font-bold tracking-[0.16em] text-blue-200 uppercase">
                <span className="h-px w-8 bg-blue-300" aria-hidden="true" />
                <span>{siteConfig.company.tradingName}</span>
              </p>

              <h1 className="mt-4 text-[clamp(2.25rem,1.2rem+4.2vw,4.25rem)] font-extrabold tracking-[-0.03em] leading-[1.05]">
                <span className="block">Find a Property</span>
                <span className="block text-blue-300 text-balance">That Fits Your Plans.</span>
              </h1>

              <p className="mt-4 sm:mt-5 text-base sm:text-lg text-blue-50 max-w-lg leading-relaxed">
                Land, homes and commercial space for sale, rent and lease.
              </p>

              <div className="mt-7 flex flex-col sm:flex-row gap-3">
                <a href="/properties" onClick={(e) => handleNavClick(e, '/properties')} className="btn btn-light">
                  <span>Explore Properties</span>
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                </a>
                <a href="/subscriptions" onClick={(e) => handleNavClick(e, '/subscriptions')} className="btn btn-outline-light">
                  List your property
                </a>
              </div>

              <ul className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-sm font-medium text-blue-100">
                {[siteConfig.company.rcNumber, 'Office in Ikota, Lagos', 'WhatsApp enquiries'].map((fact) => (
                  <li key={fact} className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-blue-300 shrink-0" aria-hidden="true" />
                    <span>{fact}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
