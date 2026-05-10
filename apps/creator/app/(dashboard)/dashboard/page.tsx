import Link from 'next/link';

/**
 * Empty-state dashboard (Phase 1L).
 *
 * Tagline appears here per build prompt §brand discipline + DoD #9
 * (must appear on the empty dashboard state).
 */
export default function DashboardPage() {
  return (
    <div className="mx-auto max-w-3xl px-6 py-20 text-center">
      <p className="text-sm uppercase tracking-wider text-swi-ink-soft">Your stories</p>
      <h1 className="mt-3 font-display text-4xl font-bold text-swi-ink">
        Imagine it. <span className="text-swi-accent">It&rsquo;s real.</span>
      </h1>
      <p className="mx-auto mt-4 max-w-md text-pretty text-swi-ink-muted">
        You haven&rsquo;t created a story yet. Start with a prompt and bring your first
        illustrated story to life in under five minutes.
      </p>
      <div className="mt-10">
        <Link
          href="/create"
          className="inline-block rounded-swi bg-swi-accent px-6 py-3 font-medium text-swi-accent-fg shadow-swi-card transition hover:opacity-90"
        >
          Create your first story
        </Link>
      </div>
    </div>
  );
}
