// Phase 1G: review the StoryBrain draft, compare AI vs creator content rating,
// inline-edit text, then approve to trigger Phase 1H illustration pipeline.
export default async function StoryDraftPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="mx-auto max-w-3xl px-6 py-12">
      <p className="text-xs uppercase tracking-wider text-swi-ink-soft">Draft review</p>
      <h1 className="mt-1 font-display text-3xl font-semibold text-swi-ink">{id.slice(0, 8)}</h1>
      <p className="mt-3 text-swi-ink-muted">
        Phase 1G: draft review with rating-comparison banner lands here.
      </p>
    </div>
  );
}
