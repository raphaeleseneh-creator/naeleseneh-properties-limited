import React, { useEffect } from 'react';
import { ArrowUpRight, Check } from 'lucide-react';
import { WhatsAppEnquiryLink } from '../components/WhatsAppEnquiryLink';
import { useAppState } from '../context/AppStateContext';

const plans = [
  { limit: 20, price: '₦30,000', description: 'For independent realtors with a focused property portfolio.' },
  { limit: 50, price: '₦50,000', description: 'For realtors and agencies with more properties to showcase.' },
] as const;

const benefits = [
  'Your own dashboard to upload and manage properties',
  'Publish directly once your listing access is approved',
  'Your name and agency displayed on your listings',
  'Buyer enquiries handled by our office and passed to you',
];

export const SubscriptionsPage: React.FC = () => {
  const { siteConfig, navigate, setPageMeta } = useAppState();

  useEffect(() => {
    setPageMeta({
      title: `Realtor Subscriptions | ${siteConfig.company.legalName}`,
      description: 'List your properties with Naeleseneh Properties. Choose up to 20 listings for ₦30,000 per month or up to 50 listings for ₦50,000 per month.',
    });
  }, [setPageMeta, siteConfig.company.legalName]);

  const handleNav = (event: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(href);
  };

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16">
      <div className="max-w-3xl">
        <p className="text-xs font-semibold tracking-wider text-[#1E40AF] uppercase">For independent realtors &amp; agencies</p>
        <h1 className="mt-3 text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900">A plan for your property portfolio.</h1>
        <p className="mt-5 text-base sm:text-lg leading-relaxed text-slate-600">
          List your properties on {siteConfig.company.tradingName}. Choose your monthly allowance, manage your listings from your dashboard, and let our office coordinate buyer enquiries.
        </p>
      </div>

      <section aria-labelledby="plans-heading" className="mt-10 sm:mt-12">
        <h2 id="plans-heading" className="text-xl font-bold text-slate-900">Monthly listing subscriptions</h2>
        <p className="mt-2 text-sm text-slate-600">Prices are in Nigerian naira. Choose a plan to enquire on WhatsApp.</p>
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          {plans.map((plan) => (
            <article key={plan.limit} aria-labelledby={`plan-${plan.limit}`} className="flex flex-col rounded-2xl border border-slate-200 bg-slate-50 p-6 sm:p-8">
              <h3 id={`plan-${plan.limit}`} className="text-xl font-bold text-[#1E40AF]">{plan.limit}-listing plan</h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">{plan.description}</p>
              <p className="mt-6 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900">{plan.price}</span>
                <span className="text-base text-slate-600">/ month</span>
              </p>
              <p className="mt-3 font-semibold text-slate-900">1–{plan.limit} property listings per month</p>
              <ul className="my-7 space-y-3 border-t border-slate-200 pt-6">
                {benefits.map((benefit) => (
                  <li key={benefit} className="flex items-start gap-3 text-sm leading-relaxed text-slate-700">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#1E40AF]" aria-hidden="true" />
                    {benefit}
                  </li>
                ))}
              </ul>
              <WhatsAppEnquiryLink
                intent="listing"
                sourcePage="/subscriptions"
                details={{ message: `I would like the ${plan.limit}-listing subscription: 1–${plan.limit} property listings per month at ${plan.price} per month. Please share the payment details and help me activate listing access for my account.` }}
                className="mt-auto w-full"
              >
                Enquire about the {plan.limit}-listing plan
              </WhatsAppEnquiryLink>
            </article>
          ))}
        </div>
        <p className="mt-4 text-sm leading-relaxed text-slate-600">Your chosen plan is included in the WhatsApp message. Review it and tap Send. The office will confirm payment arrangements and approve your listing access.</p>
      </section>

      <section aria-labelledby="getting-started-heading" className="mt-14 border-t border-slate-200 pt-10">
        <h2 id="getting-started-heading" className="text-2xl font-bold text-slate-900">From choosing a plan to posting properties</h2>
        <ol className="mt-6 grid gap-8 md:grid-cols-3">
          {[
            ['Choose your plan', 'Send the office a WhatsApp enquiry using one of the plan buttons above.'],
            ['Arrange your access', 'Share your account email and agency details. The office will confirm payment and set your monthly listing allowance.'],
            ['Start listing', 'Once approved, sign in to your dashboard to upload photos, add property details and publish your listings.'],
          ].map(([title, description], index) => (
            <li key={title}>
              <p className="text-sm font-bold text-[#1E40AF]">0{index + 1}</p>
              <h3 className="mt-2 text-lg font-bold text-slate-900">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{description}</p>
            </li>
          ))}
        </ol>
        <a href="/account" onClick={(event) => handleNav(event, '/account')} className="mt-8 inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 px-5 py-3 text-sm font-semibold text-[#1E40AF] hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E40AF]">
          Sign in or create an account <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </a>
      </section>
    </main>
  );
};
