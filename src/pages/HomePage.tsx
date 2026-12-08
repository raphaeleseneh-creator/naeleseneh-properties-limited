import React, { useEffect, useMemo } from 'react';
import { ArrowRight, ArrowUpRight, CalendarCheck, MessageCircle, Search } from 'lucide-react';
import { HeroSection } from '../components/HeroSection';
import { PropertyCard } from '../components/PropertyCard';
import { QuickSearchBar } from '../components/QuickSearchBar';
import { PropertyGridSkeleton } from '../components/Skeletons';
import { SmartImage } from '../components/SmartImage';
import { WhatsAppEnquiryLink } from '../components/WhatsAppEnquiryLink';
import { useAppState } from '../context/AppStateContext';
import { MEDIA_ASSETS } from '../data/media';

const BROWSE_TILES = [
  { label: 'Land', hint: 'Plots and acreage', href: '/properties?category=land', image: MEDIA_ASSETS.landedEstatePlot },
  { label: 'Homes', hint: 'Houses and flats', href: '/properties?category=residential', image: MEDIA_ASSETS.detachedDuplex },
  { label: 'Commercial', hint: 'Offices and shops', href: '/properties?category=commercial', image: MEDIA_ASSETS.commercialTower },
  { label: 'Rentals', hint: 'Rent a space', href: '/properties?transaction=rent', image: MEDIA_ASSETS.waterfrontApartments },
];

const STEPS = [
  { icon: Search, title: 'Search', body: 'Filter by location, property type and budget to build your shortlist.' },
  { icon: MessageCircle, title: 'Enquire', body: 'Message us on WhatsApp or send the form. The property details go with it.' },
  { icon: CalendarCheck, title: 'Inspect', body: 'We confirm a date and time so you can see the property before you commit.' },
];

export const HomePage: React.FC = () => {
  const { listings, listingsLoading, siteConfig, navigate, setPageMeta } = useAppState();

  useEffect(() => {
    setPageMeta({
      title: siteConfig.seo.defaultTitle,
      description: siteConfig.seo.defaultDescription,
    });
  }, [setPageMeta, siteConfig.seo.defaultDescription, siteConfig.seo.defaultTitle]);

  const publishedListings = useMemo(
    () => listings.filter((item) => item.published),
    [listings]
  );

  const featuredListings = useMemo(() => {
    const flagged = publishedListings.filter((item) => item.featured);
    return (flagged.length > 0 ? flagged : publishedListings).slice(0, 3);
  }, [publishedListings]);

  const recentListings = useMemo(() => {
    const featuredIds = new Set(featuredListings.map((f) => f.id));
    return publishedListings.filter((item) => !featuredIds.has(item.id)).slice(0, 4);
  }, [featuredListings, publishedListings]);

  const handleNav = (e: React.MouseEvent<HTMLAnchorElement>, to: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(to);
  };

  return (
    <main>
      <HeroSection />
      <QuickSearchBar />

      {/* Browse by type: large picture tiles, two across on phones and four on wider screens */}
      <section aria-labelledby="browse-heading" className="shell pt-14 sm:pt-20">
        <p className="eyebrow">Start here</p>
        <h2 id="browse-heading" className="section-title">What are you looking for?</h2>
        <ul className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 lg:gap-6">
          {BROWSE_TILES.map((tile) => (
            <li key={tile.label}>
              <a
                href={tile.href}
                onClick={(e) => handleNav(e, tile.href)}
                className="group relative block aspect-square md:aspect-[3/4] overflow-hidden rounded-2xl bg-slate-200"
              >
                <SmartImage
                  src={tile.image}
                  alt=""
                  sizes="(max-width: 768px) 50vw, 25vw"
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
                <span className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-navy-950/25 to-transparent" aria-hidden="true" />
                <span className="absolute inset-x-0 bottom-0 p-4 lg:p-5 text-white">
                  <span className="flex items-center justify-between gap-2 text-lg lg:text-xl font-extrabold">
                    {tile.label}
                    <ArrowUpRight className="w-5 h-5 shrink-0" aria-hidden="true" />
                  </span>
                  <span className="mt-0.5 block text-xs sm:text-sm text-blue-100">{tile.hint}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>

      {/* Featured properties */}
      <section className="shell pt-14 sm:pt-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6">
          <div>
            <p className="eyebrow">Featured selection</p>
            <h2 className="section-title">Highlighted land &amp; residences</h2>
          </div>
          <a
            href="/properties"
            onClick={(e) => handleNav(e, '/properties')}
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-royal-700 hover:text-royal-800 whitespace-nowrap shrink-0"
          >
            <span>Browse all properties</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </a>
        </div>

        {listingsLoading ? (
          <PropertyGridSkeleton />
        ) : featuredListings.length > 0 ? (
          <div className="space-y-6">
            <PropertyCard listing={featuredListings[0]} featuredLayout priority />
            {featuredListings.length > 1 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 lg:gap-6">
                {featuredListings.slice(1, 3).map((item) => (
                  <PropertyCard key={item.id} listing={item} />
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-blue-100 bg-royal-50 p-6 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="max-w-xl">
              <h3 className="text-xl font-extrabold text-navy-900">New properties are coming soon</h3>
              <p className="mt-2 text-sm sm:text-base text-slate-600 leading-relaxed">
                Tell us the location and budget you have in mind, and our team will help you find a property.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              <WhatsAppEnquiryLink sourcePage="/" className="min-h-12">Ask on WhatsApp</WhatsAppEnquiryLink>
              <a href="/contact" onClick={(e) => handleNav(e, '/contact')} className="btn btn-secondary">
                Send an enquiry
              </a>
            </div>
          </div>
        )}
      </section>

      {/* Recent listings: only when there is more than the featured selection */}
      {recentListings.length > 0 && (
        <section className="shell pt-14 sm:pt-20">
          <p className="eyebrow">Latest additions</p>
          <h2 className="section-title">Recently listed</h2>
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-6">
            {/* Two on phones, a 2×2 block on tablets, one row of three on desktops */}
            {recentListings.map((item, index) => (
              <div key={item.id} className={`grid ${index === 2 ? 'max-sm:hidden' : index === 3 ? 'max-sm:hidden lg:hidden' : ''}`}>
                <PropertyCard listing={item} />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* How it works */}
      <section aria-labelledby="steps-heading" className="mt-14 sm:mt-20 bg-slate-50 border-y border-slate-200 py-14 sm:py-20">
        <div className="shell">
          <p className="eyebrow">How it works</p>
          <h2 id="steps-heading" className="section-title">From search to inspection</h2>
          <ol className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4 lg:gap-6">
            {STEPS.map((step, index) => (
              <li key={step.title} className="surface p-6 flex md:block items-start gap-4">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-royal-700 text-white">
                  <step.icon className="w-5 h-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="md:mt-5 text-lg font-extrabold text-navy-900">
                    {index + 1}. {step.title}
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* About the company */}
      <section className="shell py-14 sm:py-20">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-14 items-center">
          <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-slate-200">
            <SmartImage
              src={MEDIA_ASSETS.waterfrontApartments}
              alt="Modern apartment building surrounded by palm trees"
              sizes="(max-width: 768px) 100vw, 50vw"
              className="w-full h-full object-cover"
            />
          </div>
          <div>
            <p className="eyebrow">About {siteConfig.company.tradingName}</p>
            <h2 className="section-title">Property transactions built on clear documentation</h2>
            <p className="mt-4 text-base text-slate-600 leading-relaxed">
              {siteConfig.company.legalName} helps buyers, tenants, landlords and corporate investors to buy, sell, rent and lease land and developed properties.
            </p>
            <div className="mt-6 flex flex-col sm:flex-row md:flex-col lg:flex-row gap-3">
              <a href="/about" onClick={(e) => handleNav(e, '/about')} className="btn btn-primary">
                About our company
              </a>
              <a href="/services" onClick={(e) => handleNav(e, '/services')} className="btn btn-secondary">
                Explore our services
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Approved Testimonials (Only displayed when approved copy is supplied) */}
      {siteConfig.testimonials.approvedItems.length > 0 && (
        <section className="border-t border-slate-200 bg-slate-50/70 py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="mb-8">
              <p className="text-xs font-semibold tracking-wider text-[#1E40AF] uppercase">
                Client Feedback
              </p>
              <h2 className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                What Clients Say
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {siteConfig.testimonials.approvedItems.map((t) => (
                <blockquote
                  key={t.id}
                  className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between gap-4"
                >
                  <p className="text-sm text-slate-700 leading-relaxed">“{t.quote}”</p>
                  <footer className="pt-3 border-t border-slate-100 text-xs">
                    <div className="font-bold text-slate-900">{t.clientName}</div>
                    <div className="text-slate-500">{t.roleOrContext}</div>
                  </footer>
                </blockquote>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Two ways to get started: looking for a property, or listing one */}
      <section className="shell pb-14 sm:pb-20 grid grid-cols-1 md:grid-cols-2 gap-4 lg:gap-6">
        <div className="rounded-3xl bg-royal-700 text-white p-7 sm:p-10 flex flex-col">
          <p className="eyebrow !text-blue-200">Buyers &amp; tenants</p>
          <h2 className="mt-3 text-2xl lg:text-3xl font-extrabold tracking-tight text-balance">Can’t find what you need?</h2>
          <p className="mt-3 mb-6 text-sm sm:text-base text-blue-100 leading-relaxed">
            Send your preferred location and budget and our team will follow up directly.
          </p>
          <a href="/contact" onClick={(e) => handleNav(e, '/contact')} className="btn btn-light mt-auto self-stretch sm:self-start">
            Contact us
            <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
          </a>
        </div>
        <div className="rounded-3xl bg-navy-900 text-white p-7 sm:p-10 flex flex-col">
          <p className="eyebrow !text-blue-200">Realtors &amp; agencies</p>
          <h2 className="mt-3 text-2xl lg:text-3xl font-extrabold tracking-tight text-balance">List your properties with us</h2>
          <p className="mt-3 mb-6 text-sm sm:text-base text-blue-100 leading-relaxed">
            Up to 20 listings a month for ₦30,000, or up to 50 for ₦50,000.
          </p>
          <a href="/subscriptions" onClick={(e) => handleNav(e, '/subscriptions')} className="btn btn-outline-light mt-auto self-stretch sm:self-start">
            View listing plans
            <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
          </a>
        </div>
      </section>
    </main>
  );
};
