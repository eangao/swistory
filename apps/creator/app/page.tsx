import Link from 'next/link';

export default function LandingPage() {
  return (
    <div className="mx-auto flex max-w-3xl flex-col items-center px-6 py-24 text-center">
      <span className="rounded-swi bg-swi-accent-soft px-3 py-1 text-xs font-medium uppercase tracking-wider text-swi-ink-muted">
        Phase 1 build &middot; preview
      </span>

      <h1 className="mt-6 text-balance font-display text-5xl font-bold leading-tight text-swi-ink md:text-6xl">
        Imagine it. <span className="text-swi-accent">It&rsquo;s real.</span>
      </h1>

      <p className="mt-6 max-w-xl text-pretty text-lg leading-relaxed text-swi-ink-muted">
        swiStory turns a prompt into a complete illustrated story &mdash; text, character art,
        cover, and a downloadable PDF &mdash; in under five minutes.
      </p>

      <div className="mt-10 flex flex-col gap-3 sm:flex-row">
        <Link
          href="/sign-up"
          className="rounded-swi bg-swi-accent px-6 py-3 font-medium text-swi-accent-fg shadow-swi-card transition hover:opacity-90"
        >
          Start creating
        </Link>
        <Link
          href="/sign-in"
          className="rounded-swi border border-swi-border px-6 py-3 font-medium text-swi-ink transition hover:bg-swi-surface-warm"
        >
          Sign in
        </Link>
      </div>

      <p className="mt-12 text-xs text-swi-ink-soft">
        For creators. Pages priced from $9/month.
      </p>
    </div>
  );
}
