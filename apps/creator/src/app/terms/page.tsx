import type { Metadata } from "next";
import { TERMS_EFFECTIVE } from "@swistory/shared/legal";
import { LegalPage } from "@/components/legal-page";
import { termsSections } from "@/lib/legal-text";

export const metadata: Metadata = { title: "Terms" };

export default function TermsPage() {
  return <LegalPage title="Terms" effective={TERMS_EFFECTIVE} sections={termsSections()} />;
}
