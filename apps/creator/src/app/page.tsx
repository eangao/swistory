// The foundation's placeholder: the mock's landing page with nothing to press, because no other
// page exists yet. Roadmap item 3 replaces it with the real landing page.

const STEPS = [
  {
    title: "Tell us your idea",
    body: "A few words is enough. Choose a Bible story or a character-building story.",
  },
  {
    title: "We write the story plan",
    body: "Your idea becomes a full story plan that you can read and change.",
  },
  {
    title: "Check every page",
    body: "Change the words or ask for a new picture. Nothing reaches a child until you approve it.",
  },
  {
    title: "Read, download or watch",
    body: "Read together in the app, print the book, or turn it into a video.",
  },
];

export default function HomePage() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b-(length:--swi-border-width) border-swi-border bg-swi-surface px-5 py-4 sm:px-8">
        <p className="font-display text-2xl font-bold text-swi-primary">swiStory</p>
      </header>

      <main className="mx-auto flex w-full max-w-304 flex-1 flex-col gap-11 px-5 py-8 sm:px-8">
        <section className="flex max-w-3xl flex-col items-start gap-5">
          <p className="rounded-swi-pill border-(length:--swi-border-width) border-swi-accent-border bg-swi-accent-soft px-4 py-1.5 text-sm font-bold text-swi-accent-ink">
            We are building this
          </p>
          <h1 className="font-display text-4xl leading-[1.05] font-bold text-balance sm:text-[3.5rem]">
            Story books for your child, made from your idea
          </h1>
          <p className="text-lg leading-normal text-pretty text-swi-ink-muted sm:text-xl">
            Bible stories and character-building stories with pictures, read-along narration and video. You
            check every page before your child sees it.
          </p>
        </section>

        <section className="flex flex-col gap-4">
          <h2 id="how-it-works" className="font-display text-[2rem] leading-tight font-bold">
            How it works
          </h2>
          <ol aria-labelledby="how-it-works" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, index) => (
              <li
                key={step.title}
                className="flex flex-col gap-2 rounded-swi-card border-(length:--swi-border-width) border-swi-border bg-swi-surface p-5"
              >
                <span
                  aria-hidden="true"
                  className="flex size-10 items-center justify-center rounded-full bg-swi-accent font-display text-[1.375rem] font-bold"
                >
                  {index + 1}
                </span>
                <h3 className="text-lg font-bold">{step.title}</h3>
                <p className="leading-[1.45] text-swi-ink-muted">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <footer className="mt-auto border-t-(length:--swi-border-width) border-swi-border pt-4 text-[0.9375rem] text-swi-ink-muted">
          Stories and pictures are made with AI and checked by you. Children read without an account.
        </footer>
      </main>
    </div>
  );
}
