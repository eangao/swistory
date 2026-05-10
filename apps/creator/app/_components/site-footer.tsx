import Link from 'next/link';

/**
 * Verbatim disclaimer required on every page (build prompt §brand discipline).
 * Same string also embedded on every PDF export and on every published-story page.
 */
export const STANDARD_DISCLAIMER =
  'swiStory is an AI-powered story creation platform. Generated content should be reviewed before publishing. Users are responsible for all published content.';

export function SiteFooter() {
  return (
    <footer className="border-t border-swi-border bg-swi-surface-warm">
      <div className="mx-auto max-w-6xl px-6 py-10">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <Link href="/" className="text-lg font-semibold text-swi-ink">
              swiStory
            </Link>
            <p className="mt-1 text-sm italic text-swi-ink-muted">Imagine it. It&rsquo;s real.</p>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-swi-ink-muted">
            <Link href="/dashboard" className="hover:text-swi-ink">Dashboard</Link>
            <Link href="/create" className="hover:text-swi-ink">Create</Link>
            <Link href="/settings" className="hover:text-swi-ink">Settings</Link>
            <Link href="/legal/terms" className="hover:text-swi-ink">Terms</Link>
            <Link href="/legal/privacy" className="hover:text-swi-ink">Privacy</Link>
          </nav>
        </div>
        <p className="mt-8 max-w-3xl text-xs leading-relaxed text-swi-ink-soft">
          {STANDARD_DISCLAIMER}
        </p>
        <p className="mt-3 text-xs text-swi-ink-soft">
          &copy; {new Date().getFullYear()} Veloxspire Information Technology Solutions. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
