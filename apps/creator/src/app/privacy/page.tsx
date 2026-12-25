import type { Metadata } from "next";
import { PRIVACY_EFFECTIVE } from "@swistory/shared/legal";
import { LegalPage } from "@/components/legal-page";
import { privacySections } from "@/lib/legal-text";

export const metadata: Metadata = { title: "Privacy notice" };

export default function PrivacyPage() {
  return <LegalPage title="Privacy notice" effective={PRIVACY_EFFECTIVE} sections={privacySections()} />;
}
