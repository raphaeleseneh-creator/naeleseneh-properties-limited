import React from 'react';
import { Bath, BedDouble, MapPin, Ruler } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import type { PropertyListing } from '../types/realEstate';
import { formatCategoryLabel, formatTransactionLabel } from '../utils/propertyFilters';
import { SmartImage } from './SmartImage';
import { WhatsAppEnquiryLink } from './WhatsAppEnquiryLink';

interface PropertyCardProps {
  listing: PropertyListing;
  featuredLayout?: boolean;
  priority?: boolean;
}

export const PropertyCard: React.FC<PropertyCardProps> = ({
  listing,
  featuredLayout = false,
  priority = false,
}) => {
  const { navigate } = useAppState();
  const primaryPhoto = listing.photos[0];
  const detailHref = `/properties/${listing.slug}`;
  const { bedrooms, bathrooms, landSize } = listing.specifications;
  const listedBy = listing.attribution?.company || listing.attribution?.name;

  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(detailHref);
  };

  const availabilityBadge =
    listing.availability === 'Available'
      ? 'bg-emerald-700 text-white'
      : listing.availability === 'Under Offer'
      ? 'bg-amber-700 text-white'
      : 'bg-slate-700 text-white';

  return (
    <article
      className={`group surface relative flex flex-col overflow-hidden transition-colors hover:border-royal-700/40 ${
        featuredLayout ? 'md:grid md:grid-cols-2 lg:grid-cols-12' : ''
      }`}
    >
      <div
        className={`relative overflow-hidden bg-slate-100 ${
          featuredLayout ? 'aspect-[4/3] md:aspect-auto md:min-h-[340px] lg:col-span-7' : 'aspect-[4/3]'
        }`}
      >
        <a
          href={detailHref}
          onClick={handleClick}
          className="absolute inset-0 focus-visible:outline-offset-[-4px]"
          aria-label={`View details for ${listing.title}`}
        >
          <SmartImage
            src={primaryPhoto?.url ?? ''}
            alt={primaryPhoto?.alt ?? listing.title}
            priority={priority}
            sizes={featuredLayout ? '(max-width: 768px) 100vw, 58vw' : '(max-width: 640px) 100vw, (max-width: 1200px) 50vw, 33vw'}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
          />
        </a>
        <div className="pointer-events-none absolute inset-x-3 top-3 flex flex-wrap items-start justify-between gap-2 text-xs font-bold">
          <span className="rounded-full bg-white px-3 py-1 text-navy-900 shadow-sm">
            {formatTransactionLabel(listing.transactionType)}
          </span>
          <span className={`rounded-full px-3 py-1 shadow-sm ${availabilityBadge}`}>{listing.availability}</span>
        </div>
      </div>

      <div className={`flex flex-1 flex-col p-5 ${featuredLayout ? 'sm:p-6 lg:p-8 lg:col-span-5 md:justify-center' : ''}`}>
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          {formatCategoryLabel(listing.category)}
          <span aria-hidden="true"> · </span>
          <span className="font-mono tabular-nums normal-case">{listing.referenceCode}</span>
          {listing.isSample && ' · Sample'}
        </p>

        <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
          <span className={`font-extrabold tracking-tight text-royal-700 tabular-nums ${featuredLayout ? 'text-2xl lg:text-3xl' : 'text-2xl'}`}>
            {listing.priceDisplay}
          </span>
          {listing.priceCadence && <span className="text-sm text-slate-500">{listing.priceCadence}</span>}
        </p>

        <h3 className={`mt-1.5 font-bold leading-snug tracking-tight text-navy-900 ${featuredLayout ? 'text-xl lg:text-2xl' : 'text-lg line-clamp-2'}`}>
          <a href={detailHref} onClick={handleClick} className="hover:text-royal-700 transition-colors">
            {listing.title}
          </a>
        </h3>

        <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-600">
          <MapPin className="w-4 h-4 text-royal-700 shrink-0" aria-hidden="true" />
          <span>
            {listing.location.area}, {listing.location.city}
          </span>
        </p>

        {featuredLayout && (
          <p className="mt-3 text-sm leading-relaxed text-slate-600 line-clamp-3">{listing.summary}</p>
        )}

        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-sm font-medium text-slate-700">
          {typeof bedrooms === 'number' && (
            <li className="flex items-center gap-1.5">
              <BedDouble className="w-4 h-4 text-slate-500" aria-hidden="true" />
              {bedrooms} {bedrooms === 1 ? 'bed' : 'beds'}
            </li>
          )}
          {typeof bathrooms === 'number' && (
            <li className="flex items-center gap-1.5">
              <Bath className="w-4 h-4 text-slate-500" aria-hidden="true" />
              {bathrooms} {bathrooms === 1 ? 'bath' : 'baths'}
            </li>
          )}
          {landSize && (
            <li className="flex items-center gap-1.5">
              <Ruler className="w-4 h-4 text-slate-500" aria-hidden="true" />
              {landSize}
            </li>
          )}
        </ul>

        {listedBy && <p className="mt-3 text-xs font-semibold text-slate-500">Listed by {listedBy}</p>}

        <div className="mt-auto pt-4">
          <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-4">
            <a href={detailHref} onClick={handleClick} className="btn btn-primary !px-3">
              View details
            </a>
            <WhatsAppEnquiryLink listing={listing} className="!px-3">
              WhatsApp
            </WhatsAppEnquiryLink>
          </div>
        </div>
      </div>
    </article>
  );
};
