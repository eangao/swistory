// Phase 1I: page-by-page editor with rich text, drag-and-drop reorder,
// regenerate-illustration controls (max 3 per page), 4 layout templates.
export default async function StoryEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="mx-auto max-w-5xl px-6 py-12">
      <p className="text-xs uppercase tracking-wider text-swi-ink-soft">Story</p>
      <h1 className="mt-1 font-display text-3xl font-semibold text-swi-ink">
        Editor &middot; {id.slice(0, 8)}
      </h1>
      <p className="mt-3 text-swi-ink-muted">Phase 1I: editor UI lands here.</p>
    </div>
  );
}
