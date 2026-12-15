import nodemailer, { type Transporter } from "nodemailer";

export function emailConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM);
}

let transport: Transporter | null = null;

function transporter() {
  if (!emailConfigured()) throw new Error("SMTP is not configured.");
  const port = Number(process.env.SMTP_PORT || "587");
  transport ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || "" }
      : undefined,
  });
  return transport;
}

export async function sendEmail(input: { to: string; subject: string; text: string; html?: string }) {
  await transporter().sendMail({ from: process.env.SMTP_FROM, ...input });
}
