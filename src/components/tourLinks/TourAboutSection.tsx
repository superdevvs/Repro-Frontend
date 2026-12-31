import { Badge } from '@/components/ui/badge';
import { normalizeTourDescription } from './tourDisplayUtils';

type TourAboutSectionProps = {
  description?: unknown;
  propertyType?: string;
  listingType?: unknown;
  propertyStatus?: unknown;
};

const normalizeText = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  return String(value).trim();
};

const formatLabel = (value: string): string =>
  value.replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());

export function TourAboutSection({
  description,
  propertyType,
  listingType,
  propertyStatus,
}: TourAboutSectionProps) {
  const normalizedDescription = normalizeTourDescription(description);
  const normalizedListingType = normalizeText(listingType);
  const normalizedPropertyStatus = normalizeText(propertyStatus);
  const visiblePropertyStatus = normalizedPropertyStatus.toLowerCase() === 'available'
    ? ''
    : normalizedPropertyStatus;

  if (!normalizedDescription && !propertyType && !normalizedListingType && !visiblePropertyStatus) {
    return null;
  }

  return (
    <section id="about" className="max-w-6xl mx-auto px-6 mt-10">
      {(propertyType || normalizedListingType || visiblePropertyStatus) && (
        <div className={`flex flex-wrap items-center gap-2${normalizedDescription ? ' mb-4' : ''}`}>
          {propertyType && (
            <dl className="mr-2 min-w-0">
              <dt className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">Property type</dt>
              <dd className="break-words text-base font-bold text-foreground">{propertyType}</dd>
            </dl>
          )}
          {normalizedListingType && (
            <Badge variant="secondary">{formatLabel(normalizedListingType)}</Badge>
          )}
          {visiblePropertyStatus && (
            <Badge variant="outline">{formatLabel(visiblePropertyStatus)}</Badge>
          )}
        </div>
      )}
      {normalizedDescription && (
        <>
          <h2 className="text-3xl md:text-4xl font-extrabold text-foreground mb-4">
            About
          </h2>
          <p className="text-muted-foreground leading-relaxed whitespace-pre-line text-sm md:text-base">
            {normalizedDescription}
          </p>
        </>
      )}
    </section>
  );
}
