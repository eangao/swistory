import "server-only";
import { emailEnv } from "../env";
import { createResendSender } from "./resend";
import { createRecordingSender, type EmailSender } from "./sender";

const DEFAULT_FROM = "swiStories <noreply@swistories.com>";

let sender: EmailSender | undefined;

/** Resend when RESEND_API_KEY is set; otherwise emails are recorded and nothing is sent. */
export function getEmailSender(): EmailSender {
  if (!sender) {
    const { RESEND_API_KEY, EMAIL_FROM } = emailEnv();
    sender = RESEND_API_KEY
      ? createResendSender(RESEND_API_KEY, EMAIL_FROM ?? DEFAULT_FROM)
      : createRecordingSender();
  }
  return sender;
}

export { createResendSender } from "./resend";
export { createRecordingSender } from "./sender";
export type { Email, EmailSender, RecordingSender } from "./sender";
