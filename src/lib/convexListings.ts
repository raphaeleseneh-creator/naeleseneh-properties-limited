import type { PropertyListing } from '../types/realEstate';

export interface ConvexPublicListing {
  _id: string;
  referenceCode?: string;
  slug?: string;
  title: string;
  summary: string;
  description: string;
  transactionType: PropertyListing['transactionType'];
  category: PropertyListing['category'];
  location: PropertyListing['location'];
  priceNumeric: number;
  priceDisplay: string;
  priceCadence?: string;
  availability: PropertyListing['availability'];
  featured: boolean;
  specifications: PropertyListing['specifications'];
  features: string[];
  photoUrls: string[];
  attribution: { name?: string; company?: string; phone?: string };
  updatedAt: number;
}

export function toPropertyListing(row: ConvexPublicListing): PropertyListing {
  return {
    id: row._id,
    referenceCode: row.referenceCode ?? 'Pending reference',
    slug: row.slug ?? row._id,
    title: row.title,
    summary: row.summary,
    description: row.description,
    transactionType: row.transactionType,
    category: row.category,
    location: row.location,
    priceNumeric: row.priceNumeric,
    priceDisplay: row.priceDisplay,
    priceCadence: row.priceCadence,
    availability: row.availability,
    published: true,
    featured: row.featured,
    specifications: row.specifications,
    features: row.features,
    photos: row.photoUrls.map((url, index) => ({
      id: `${row._id}-${index}`,
      url,
      alt: `${row.title} photo ${index + 1}`,
    })),
    isSample: false,
    updatedAt: new Date(row.updatedAt).toISOString().slice(0, 10),
    attribution: row.attribution,
  };
}
