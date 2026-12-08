import React, { useId, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import type { PriceBand, PropertyCategory, TransactionType } from '../types/realEstate';
import { buildFilterSearchParams, DEFAULT_PROPERTY_FILTERS, priceBandsFor, validPriceBand } from '../utils/propertyFilters';

const TRANSACTION_TABS: Array<{ value: TransactionType | 'all'; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'sale', label: 'Buy' },
  { value: 'rent', label: 'Rent' },
  { value: 'lease', label: 'Lease' },
];

export const QuickSearchBar: React.FC = () => {
  const { listings, navigate } = useAppState();
  const baseId = useId();

  const [transaction, setTransaction] = useState<TransactionType | 'all'>('all');
  const [category, setCategory] = useState<PropertyCategory | 'all'>('all');
  const [location, setLocation] = useState<string>('all');
  const [priceBand, setPriceBand] = useState<PriceBand>('all');

  const locations = useMemo(() => {
    const areas = new Set<string>();
    listings
      .filter((l) => l.published)
      .forEach((l) => {
        areas.add(l.location.area);
      });
    return Array.from(areas).sort();
  }, [listings]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const qs = buildFilterSearchParams({
      ...DEFAULT_PROPERTY_FILTERS,
      transaction,
      category,
      location,
      priceBand,
    });
    navigate(`/properties${qs}`);
  };

  const fieldClass =
    'w-full h-12 px-3 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-navy-900 focus:border-royal-700 focus:outline-none focus:ring-2 focus:ring-royal-700/20';
  const labelClass = 'block text-xs font-bold text-slate-600 mb-1.5';

  return (
    <section aria-label="Quick property search" className="shell relative z-20 -mt-14 sm:-mt-20 lg:-mt-24">
      <form onSubmit={handleSearch} className="surface mx-auto max-w-5xl p-3.5 sm:p-5 !shadow-2xl !shadow-slate-900/15">
        <div role="group" aria-label="Buy, rent or lease" className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1 sm:inline-grid">
          {TRANSACTION_TABS.map((tab) => {
            const active = transaction === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setTransaction(tab.value);
                  setPriceBand((band) => validPriceBand(band, tab.value));
                }}
                className={`min-h-11 rounded-lg px-3 sm:px-7 text-sm font-bold transition-colors cursor-pointer ${
                  active ? 'bg-royal-700 text-white shadow-sm' : 'text-slate-600 hover:text-navy-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="mt-3.5 grid grid-cols-2 md:grid-cols-4 gap-3 items-end">
          <div>
            <label htmlFor={`${baseId}-category`} className={labelClass}>
              Property type
            </label>
            <select
              id={`${baseId}-category`}
              value={category}
              onChange={(e) => setCategory(e.target.value as PropertyCategory | 'all')}
              className={fieldClass}
            >
              <option value="all">All types</option>
              <option value="land">Land</option>
              <option value="residential">Residential</option>
              <option value="commercial">Commercial</option>
            </select>
          </div>

          <div>
            <label htmlFor={`${baseId}-location`} className={labelClass}>
              Location
            </label>
            <select id={`${baseId}-location`} value={location} onChange={(e) => setLocation(e.target.value)} className={fieldClass}>
              <option value="all">All areas</option>
              {locations.map((area) => (
                <option key={area} value={area}>
                  {area}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor={`${baseId}-price`} className={labelClass}>
              Budget
            </label>
            <select
              id={`${baseId}-price`}
              value={priceBand}
              onChange={(e) => setPriceBand(e.target.value as PriceBand)}
              className={fieldClass}
            >
              <option value="all">Any budget</option>
              {priceBandsFor(transaction).map((band) => (
                <option key={band.value} value={band.value}>
                  {band.label}
                </option>
              ))}
            </select>
          </div>

          <button type="submit" className="btn btn-primary w-full">
            <Search className="w-4 h-4" aria-hidden="true" />
            <span>Search</span>
          </button>
        </div>
      </form>
    </section>
  );
};
