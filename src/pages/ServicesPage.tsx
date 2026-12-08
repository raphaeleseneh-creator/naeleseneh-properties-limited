import React, { useEffect } from 'react';
import { ArrowRight, ArrowUpRight, Building2, Check, Compass, KeyRound, Landmark } from 'lucide-react';
import { PageHero } from '../components/PageHero';
import { SmartImage } from '../components/SmartImage';
import { useAppState } from '../context/AppStateContext';
import { MEDIA_ASSETS } from '../data/media';
import { WhatsAppEnquiryLink } from '../components/WhatsAppEnquiryLink';

const SERVICES = [
  {
    icon: Landmark,
    image: MEDIA_ASSETS.landedEstatePlot,
    imageAlt: 'Serviced estate land with a paved road',
    title: 'Buying & selling landed properties',
    body: 'We facilitate the purchase and sale of serviced estate plots, commercial acreage, and developed residential or commercial properties. Our workflow prioritizes guided physical inspections and clear documentation review.',
    points: ['Residential and commercial land parcels', 'Completed detached and multi-unit properties', 'Seller representation and buyer inspection coordination'],
    href: '/properties?transaction=sale',
    link: 'Explore properties for sale',
  },
  {
    icon: KeyRound,
    image: MEDIA_ASSETS.waterfrontApartments,
    imageAlt: 'Mid-rise apartment building with palm trees',
    title: 'Residential & commercial rentals',
    body: 'Connecting prospective tenants with vetted apartments, family residences, retail showrooms, and holding spaces while supporting landlords with structured tenant enquiries.',
    points: ['Serviced apartments and private residences', 'Retail and showroom spaces', 'Transparent annual rental terms and guided viewings'],
    href: '/properties?transaction=rent',
    link: 'Explore rental listings',
  },
  {
    icon: Building2,
    image: MEDIA_ASSETS.commercialTower,
    imageAlt: 'Commercial office tower',
    title: 'Structured property & land leasing',
    body: 'Tailored multi-year commercial office leases and long-term ground leases for businesses seeking strategic locations without immediate capital acquisition.',
    points: ['Corporate office suites and full floors', 'Commercial land ground leases', 'Multi-year lease terms and renewal coordination'],
    href: '/properties?transaction=lease',
    link: 'Explore lease listings',
  },
];

export const ServicesPage: React.FC = () => {
  const { siteConfig, navigate, setPageMeta } = useAppState();

  useEffect(() => {
    setPageMeta({
      title: 'Our Services | Naeleseneh Properties Limited',
      description:
        'Buying and selling landed properties, residential and commercial rentals, and structured property leasing.',
    });
  }, [setPageMeta]);

  const handleNav = (e: React.MouseEvent<HTMLAnchorElement>, to: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(to);
  };

  return (
    <main>
      <PageHero
        eyebrow={`Our Services · ${siteConfig.company.tradingName}`}
        title="Real Estate Services Built Around Your Goals"
        description={`${siteConfig.company.legalName} supports buyers, sellers, tenants, landlords, and institutional investors.`}
      />

      <div className="shell py-10 sm:py-16 space-y-14">
      <section className="space-y-6 lg:space-y-8">
        {SERVICES.map((service, index) => (
          <article key={service.title} className="surface overflow-hidden grid grid-cols-1 md:grid-cols-2">
            <div className={`relative aspect-[16/10] md:aspect-auto md:min-h-[320px] bg-slate-200 ${index % 2 === 1 ? 'md:order-2' : ''}`}>
              <div className="absolute inset-0">
                <SmartImage
                  src={service.image}
                  alt={service.imageAlt}
                  sizes="(max-width: 768px) 100vw, 50vw"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="p-6 sm:p-8 lg:p-10 flex flex-col justify-center">
              <span className="grid h-12 w-12 place-items-center rounded-xl bg-royal-50 text-royal-700">
                <service.icon className="w-5 h-5" aria-hidden="true" />
              </span>
              <h2 className="mt-4 text-xl lg:text-2xl font-extrabold tracking-tight text-navy-900">{service.title}</h2>
              <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">{service.body}</p>
              <ul className="mt-4 space-y-2 text-sm text-slate-700">
                {service.points.map((point) => (
                  <li key={point} className="flex items-start gap-2">
                    <Check className="w-4 h-4 mt-0.5 shrink-0 text-royal-700" aria-hidden="true" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
              <a
                href={service.href}
                onClick={(e) => handleNav(e, service.href)}
                className="mt-5 inline-flex min-h-11 items-center gap-2 self-start text-sm font-bold text-royal-700 hover:underline"
              >
                <span>{service.link}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </a>
            </div>
          </article>
        ))}
      </section>

      {/* Sourcing & consultancy: shown once switched on in site settings */}
      {siteConfig.services.showSourcingAndConsultancy && (
        <section className="border border-blue-200 bg-[#EFF6FF]/60 rounded-2xl p-7 sm:p-10">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-2xl space-y-3">
              <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wider text-[#1E40AF] uppercase">
                <Compass className="w-4 h-4" aria-hidden="true" />
                <span>Advisory &amp; Custom Sourcing</span>
              </div>
              <h2 className="text-2xl font-bold text-slate-900">
                04. Bespoke Property Sourcing &amp; Real Estate Consultancy
              </h2>
              <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                For clients with specific location, acreage, or portfolio mandates, our advisory desk conducts targeted off-market sourcing, comparative corridor briefings, and structured transaction coordination.
              </p>
            </div>
            <a
              href="/contact"
              onClick={(e) => handleNav(e, '/contact')}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#1E40AF] text-white text-sm font-semibold hover:bg-[#17358F] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Discuss a Mandate</span>
              <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
            </a>
          </div>
        </section>
      )}

      <section className="rounded-3xl bg-navy-900 text-white p-7 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight">Ready to list a property or request a viewing?</h2>
          <p className="mt-2 text-sm sm:text-base text-blue-100">Reach out and our team will follow up directly.</p>
        </div>
        <div className="flex flex-col sm:flex-row flex-wrap gap-3 shrink-0">
          <a href="/subscriptions" onClick={(e) => handleNav(e, '/subscriptions')} className="btn btn-light">
            View listing plans <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
          </a>
          <WhatsAppEnquiryLink intent="listing" className="min-h-12" />
          <a href="/contact" onClick={(e) => handleNav(e, '/contact')} className="btn btn-outline-light">
            Other enquiries
          </a>
        </div>
      </section>
      </div>
    </main>
  );
};
