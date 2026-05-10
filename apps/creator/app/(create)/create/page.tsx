// Phase 1G: prompt textarea (2000-char limit), genre/audience/style selects,
// page-count slider 5–50, content-rating selector (K/T/M), live cost estimate.
export default function CreatePage() {
  return (
    <div className="mx-auto max-w-2xl px-6 py-12">
      <h1 className="font-display text-3xl font-semibold text-swi-ink">Create a story</h1>
      <p className="mt-2 text-swi-ink-muted">
        Phase 1G: prompt + settings + live cost estimate land here.
      </p>
    </div>
  );
}
