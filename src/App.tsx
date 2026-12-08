import React, { lazy, Suspense } from 'react';
import { PortalLoading } from './components/PortalLoading';
import { SiteFooter } from './components/SiteFooter';
import { SiteHeader } from './components/SiteHeader';
import { PageSkeleton } from './components/Skeletons';
import { WhatsAppEnquiryLink } from './components/WhatsAppEnquiryLink';
import { AppStateProvider, useAppState } from './context/AppStateContext';
const AboutPage = lazy(() => import('./pages/AboutPage').then((module) => ({ default: module.AboutPage })));
const ContactPage = lazy(() => import('./pages/ContactPage').then((module) => ({ default: module.ContactPage })));
const FaqPage = lazy(() => import('./pages/FaqPage').then((module) => ({ default: module.FaqPage })));
const HomePage = lazy(() => import('./pages/HomePage').then((module) => ({ default: module.HomePage })));
const NewsPage = lazy(() => import('./pages/NewsPage').then((module) => ({ default: module.NewsPage })));
const PropertiesPage = lazy(() => import('./pages/PropertiesPage').then((module) => ({ default: module.PropertiesPage })));
const PropertyDetailPage = lazy(() => import('./pages/PropertyDetailPage').then((module) => ({ default: module.PropertyDetailPage })));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage').then((module) => ({ default: module.ResetPasswordPage })));
const ServicesPage = lazy(() => import('./pages/ServicesPage').then((module) => ({ default: module.ServicesPage })));
const SubscriptionsPage = lazy(() => import('./pages/SubscriptionsPage').then((module) => ({ default: module.SubscriptionsPage })));
const StaffPage = lazy(() => import('./pages/StaffPage').then((module) => ({ default: module.StaffPage })));
const VerifyEmailPage = lazy(() => import('./pages/VerifyEmailPage').then((module) => ({ default: module.VerifyEmailPage })));

const AppRouterView: React.FC = () => {
  const { pathname, navigate } = useAppState();
  const normalizedPath = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');

  if (normalizedPath === '/account' || normalizedPath === '/staff' || normalizedPath.startsWith('/staff/')) {
    return <StaffPage />;
  }
  if (normalizedPath === '/verify-email') {
    return <VerifyEmailPage />;
  }
  if (normalizedPath === '/reset-password') {
    return <ResetPasswordPage />;
  }

  const isHome = normalizedPath === '/';

  let pageContent: React.ReactNode;
  if (isHome) {
    pageContent = <HomePage />;
  } else if (normalizedPath === '/properties') {
    pageContent = <PropertiesPage />;
  } else if (normalizedPath.startsWith('/properties/')) {
    const slug = decodeURIComponent(normalizedPath.slice('/properties/'.length));
    pageContent = <PropertyDetailPage slug={slug} />;
  } else if (normalizedPath === '/about') {
    pageContent = <AboutPage />;
  } else if (normalizedPath === '/services') {
    pageContent = <ServicesPage />;
  } else if (normalizedPath === '/subscriptions') {
    pageContent = <SubscriptionsPage />;
  } else if (normalizedPath === '/contact') {
    pageContent = <ContactPage />;
  } else if (normalizedPath === '/faq') {
    pageContent = <FaqPage />;
  } else if (normalizedPath === '/news') {
    pageContent = <NewsPage />;
  } else if (normalizedPath.startsWith('/news/')) {
    const slug = decodeURIComponent(normalizedPath.slice('/news/'.length));
    pageContent = <NewsPage slug={slug} />;
  } else {
    pageContent = (
      <main className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-24 text-center">
        <p className="text-xs font-semibold tracking-wider text-[#1E40AF] uppercase">404</p>
        <h1 className="mt-2 text-3xl font-extrabold text-slate-900">Page Not Found</h1>
        <p className="mt-3 text-slate-600">
          The page you requested could not be found. Explore our property directory or return home.
        </p>
        <div className="mt-6 flex justify-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="px-5 py-2.5 rounded-full bg-[#1E40AF] text-white text-sm font-semibold hover:bg-[#17358F] cursor-pointer"
          >
            Go Home
          </button>
          <button
            type="button"
            onClick={() => navigate('/properties')}
            className="px-5 py-2.5 rounded-full border border-slate-300 text-slate-800 text-sm font-semibold hover:border-[#1E40AF] cursor-pointer"
          >
            Browse Properties
          </button>
        </div>
      </main>
    );
  }

  const isPropertyDetail = normalizedPath.startsWith('/properties/');
  // These pages already put their own WhatsApp buttons in front of the visitor.
  const hasOwnWhatsApp = isPropertyDetail || normalizedPath === '/contact' || normalizedPath === '/subscriptions';

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-xl focus:bg-[#1E40AF] focus:px-5 focus:py-3 focus:text-sm focus:font-bold focus:text-white"
      >
        Skip to main content
      </a>
      {!isHome && <SiteHeader variant="standard" />}
      {/* The home page marks its own target, below the menu inside the hero. */}
      <div className="flex-1" id={isHome ? undefined : 'main-content'} tabIndex={isHome ? undefined : -1}>
        <Suspense fallback={<PageSkeleton />}>{pageContent}</Suspense>
      </div>
      <SiteFooter />
      {/* Room so the fixed bar and button never cover the last footer links. */}
      <div className={`bg-slate-950 ${isPropertyDetail ? 'h-24 lg:h-0' : hasOwnWhatsApp ? 'h-0' : 'h-16 lg:h-0'}`} aria-hidden="true" />
      {!hasOwnWhatsApp && <WhatsAppEnquiryLink variant="floating" />}
    </div>
  );
};

export default function App() {
  return (
    <AppStateProvider>
      <Suspense fallback={<PortalLoading message="Loading…" />}><AppRouterView /></Suspense>
    </AppStateProvider>
  );
}
