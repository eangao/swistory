// Phase 1I: preview = read-only rendering of the same editor view.
export default async function StoryPreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="mx-auto max-w-5xl px-6 py-12">
      <p className="text-xs uppercase tracking-wider text-swi-ink-soft">Story preview</p>
      <h1 className="mt-1 font-display text-3xl font-semibold text-swi-ink">{id.slice(0, 8)}</h1>
      <p className="mt-3 text-swi-ink-muted">Phase 1I: preview lands here.</p>
    </div>
  );
}
