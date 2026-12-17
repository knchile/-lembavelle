import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { env } from "@/lib/env";

/**
 * Transactional email over SMTP (works with any provider: Brevo, Zoho,
 * Mailgun, Amazon SES, Hostinger mail, Gmail Workspace...). When SMTP is not
 * configured the message is logged to the server console instead, so that
 * development works without credentials. Production should configure SMTP.
 */
let transporter: Transporter | null | undefined;

function getTransporter(): Transporter | null {
  if (transporter !== undefined) return transporter;
  const host = process.env.SMTP_HOST;
  if (!host) {
    transporter = null;
    return null;
  }
  transporter = nodemailer.createTransport({
    host,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: process.env.SMTP_SECURE === "true",
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD } : undefined,
  });
  return transporter;
}

export function isEmailConfigured() {
  return Boolean(process.env.SMTP_HOST);
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function renderEmail(opts: {
  heading: string;
  paragraphs: string[];
  /** Secondary buttons shown before the main call to action (e.g. one download per title). */
  links?: { label: string; href: string }[];
  /** Small print shown under the buttons. */
  note?: string;
  cta?: { label: string; href: string };
}) {
  const body =
    opts.paragraphs.map((p) => `<p style="margin:0 0 16px;line-height:1.6;white-space:pre-line">${escapeHtml(p)}</p>`).join("") +
    (opts.links ?? [])
      .map(
        (l) =>
          `<p style="margin:12px 0"><a href="${escapeHtml(l.href)}" style="display:inline-block;background:#14271F;color:#F1EBD7;padding:12px 22px;text-decoration:none;border-radius:2px;font-family:Arial,sans-serif;font-size:14px;letter-spacing:.04em">${escapeHtml(l.label)}</a></p>`,
      )
      .join("") +
    (opts.note ? `<p style="margin:16px 0 0;font-size:13px;line-height:1.5;color:#6b726c">${escapeHtml(opts.note)}</p>` : "");
  const cta = opts.cta
    ? `<p style="margin:28px 0"><a href="${escapeHtml(opts.cta.href)}" style="background:#14271F;color:#F1EBD7;padding:12px 22px;text-decoration:none;border-radius:2px;font-family:Arial,sans-serif;font-size:14px;letter-spacing:.04em">${escapeHtml(opts.cta.label)}</a></p>`
    : "";
  return `<!doctype html><html><body style="margin:0;background:#F1EBD7;padding:32px 12px;font-family:Georgia,serif;color:#171B18">
  <div style="max-width:560px;margin:0 auto;background:#FFFFFF;padding:40px 32px;border:1px solid #EAE3D1">
    <img src="${escapeHtml(env.appUrl)}/brand/logo-horizontal.png" width="190" height="44" alt="Lembavelle" style="display:block;border:0;height:44px;width:190px;font-size:24px;color:#3C2E29;margin-bottom:8px"/>
    <div style="font-size:12px;letter-spacing:.2em;text-transform:uppercase;color:#A6B3A5;margin-bottom:28px">A world within words</div>
    <h1 style="font-size:22px;font-weight:normal;margin:0 0 20px;color:#14271F">${escapeHtml(opts.heading)}</h1>
    ${body}${cta}
    <hr style="border:none;border-top:1px solid #EAE3D1;margin:28px 0 16px"/>
    <p style="font-size:12px;color:#6b726c;font-family:Arial,sans-serif">You are receiving this email because of activity on your lembavelle. account. ${escapeHtml(env.appUrl)}</p>
  </div></body></html>`;
}

export type EmailAttachment = { filename: string; content: Buffer; contentType: string };

export async function sendEmail(msg: { to: string; subject: string; html: string; text?: string; attachments?: EmailAttachment[] }) {
  const t = getTransporter();
  const from = process.env.EMAIL_FROM ?? "lembavelle. <no-reply@lembavelle.com>";
  if (!t) {
    console.info(`[email:dev] To: ${msg.to} | Subject: ${msg.subject}${msg.attachments?.length ? ` | Attachments: ${msg.attachments.map((a) => `${a.filename} (${Math.round(a.content.length / 1024)} KB)`).join(", ")}` : ""}\n${msg.text ?? msg.html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")}`);
    return { delivered: false };
  }
  try {
    await t.sendMail({ from, to: msg.to, subject: msg.subject, html: msg.html, text: msg.text, attachments: msg.attachments });
    return { delivered: true };
  } catch (err) {
    // Email failures must never break the primary flow (e.g. payment confirmation).
    console.error("[email] send failed", err);
    return { delivered: false };
  }
}
