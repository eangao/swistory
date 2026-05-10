import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Tailwind className composer. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
