import sgMail from "@sendgrid/mail";
import { env } from "../env.js";

if (env.SENDGRID_API_KEY) {
  sgMail.setApiKey(env.SENDGRID_API_KEY);
}

export type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
  text?: string;
};

export async function sendEmail({ to, subject, html, text }: SendEmailInput) {
  if (!env.SENDGRID_API_KEY) {
    throw new Error("SENDGRID_API_KEY não configurada");
  }

  await sgMail.send({
    to,
    from: { email: env.EMAIL_FROM_ADDRESS, name: env.EMAIL_FROM_NAME },
    subject,
    html,
    text,
  });
}
