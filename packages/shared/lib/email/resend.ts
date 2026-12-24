import "server-only";
import { Resend } from "resend";
import type { EmailSender } from "./sender";

/** The Resend sender. The only file that imports resend. */
export function createResendSender(apiKey: string, from: string): EmailSender {
  const resend = new Resend(apiKey);

  return {
    async send({ to, subject, react }) {
      const { data, error } = await resend.emails.send({ from, to, subject, react });

      if (error || !data) {
        throw new Error(`Email was not sent: ${error?.message ?? "no answer from the email service"}`);
      }

      return { id: data.id };
    },
  };
}
