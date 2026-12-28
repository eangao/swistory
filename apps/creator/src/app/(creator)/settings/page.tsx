import type { Metadata } from "next";
import { accountSettingsSchema } from "@swistory/shared/db/account-settings";
import { Button } from "@swistory/ui/components/button";
import { ChurchSetting } from "@/components/church-setting";
import { CreatorShell } from "@/components/creator-shell";
import { DeleteAccount } from "@/components/delete-account";
import { SettingsForm, SettingsSection } from "@/components/settings-form";
import { JESUS_CHOICES, VOICE_CHOICES } from "@/lib/setting-choices";
import { requireAccount } from "@/server/gate";
import { signOut } from "@/server/session-actions";

export const metadata: Metadata = { title: "Settings" };

/** Its actions run under this too: a safety check of a typed church. */
export const maxDuration = 60;

export default async function SettingsPage() {
  const account = await requireAccount();
  const settings = accountSettingsSchema.parse(account.settings);

  return (
    <CreatorShell account={account}>
      <div className="mx-auto flex w-full max-w-225 flex-col gap-5">
        <h1 className="font-display text-4xl leading-tight font-bold">Settings</h1>
        <SettingsForm settings={settings} voices={VOICE_CHOICES} jesusChoices={JESUS_CHOICES} />
        <ChurchSetting church={settings.church} />
        <SettingsSection title="Account" description={`Signed in as ${account.email}.`}>
          <form action={signOut}>
            <Button type="submit" variant="outline">
              Sign out
            </Button>
          </form>
          <DeleteAccount />
        </SettingsSection>
      </div>
    </CreatorShell>
  );
}
