import { LEGAL_DRAFT } from "@swistory/shared/legal";
import { Alert } from "@swistory/ui/components/alert";
import { PlainBar } from "@/components/plain-bar";
import type { LegalSection } from "@/lib/legal-text";

export function LegalPage({
  title,
  effective,
  sections,
}: {
  title: string;
  effective: string;
  sections: LegalSection[];
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <PlainBar />
      {/* max-w-2xl keeps a line at a length that is comfortable to read. */}
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-5 py-8 sm:py-12">
        {LEGAL_DRAFT && (
          <Alert tone="notice">This is a draft. It will be reviewed before swiStories opens to the public.</Alert>
        )}
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-4xl leading-tight font-bold">{title}</h1>
          <p className="text-swi-ink-muted">Effective {effective}</p>
        </div>
        <ol className="flex list-decimal flex-col gap-6 pl-6 marker:font-display marker:font-bold">
          {sections.map((section) => (
            <li key={section.title}>
              <h2 className="font-display text-xl font-bold">{section.title}</h2>
              <p className="mt-1 leading-relaxed wrap-break-word">{section.body}</p>
            </li>
          ))}
        </ol>
      </main>
    </div>
  );
}
