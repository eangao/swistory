import { cn } from '../lib/cn';

type Rating = 'K' | 'T' | 'M';

const RATING_STYLE: Record<Rating, { bg: string; label: string }> = {
  K: { bg: 'bg-swi-rating-k', label: 'K · Kids' },
  T: { bg: 'bg-swi-rating-t', label: 'T · Teen' },
  M: { bg: 'bg-swi-rating-m', label: 'M · Mature' },
};

export function RatingBadge({ rating, className }: { rating: Rating; className?: string }) {
  const { bg, label } = RATING_STYLE[rating];
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold text-white',
        bg,
        className,
      )}
      aria-label={`Content rating ${label}`}
    >
      {label}
    </span>
  );
}
