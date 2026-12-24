import type { ReactElement } from "react";

export interface Email {
  to: string;
  subject: string;
  /** A react-email template, rendered by the sender. */
  react: ReactElement;
}

/** How the app sends email. Code depends on this, never on the vendor. */
export interface EmailSender {
  send(email: Email): Promise<{ id: string }>;
}

export interface RecordingSender extends EmailSender {
  /** Every email passed to send, oldest first. */
  readonly sent: Email[];
}

/** Keeps each email and sends nothing: what the app uses with no Resend key, and tests use. */
export function createRecordingSender(): RecordingSender {
  const sent: Email[] = [];

  return {
    sent,
    async send(email) {
      sent.push(email);
      return { id: `recorded-${sent.length}` };
    },
  };
}
