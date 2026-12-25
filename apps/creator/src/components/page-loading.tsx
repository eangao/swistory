// The loading state of the signed in pages and the read page, which wait on the database.
export function PageLoading() {
  return (
    <main className="flex min-h-screen items-center justify-center px-5">
      <p role="status" className="font-display text-xl font-bold text-swi-ink-muted">
        Loading…
      </p>
    </main>
  );
}
