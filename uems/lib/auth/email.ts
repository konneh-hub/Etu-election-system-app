import "server-only";

import nodemailer from "nodemailer";

function getMailConfig() {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || "587");
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASSWORD;
  const from = process.env.SMTP_FROM;
  const baseUrl = process.env.APP_BASE_URL;

  if (!host || !Number.isInteger(port) || port < 1 || port > 65535 || !user || !pass || !from || !baseUrl) {
    throw new Error("SMTP and APP_BASE_URL must be configured before security links can be delivered.");
  }
  const parsedBaseUrl = new URL(baseUrl);
  if (process.env.NODE_ENV === "production" && parsedBaseUrl.protocol !== "https:") {
    throw new Error("APP_BASE_URL must use HTTPS in production.");
  }
  return { host, port, user, pass, from, baseUrl: parsedBaseUrl.origin };
}

export async function sendSecurityLink(input: {
  to: string;
  fullName: string;
  kind: "invitation" | "password-reset";
  token: string;
}): Promise<void> {
  const config = getMailConfig();
  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    auth: { user: config.user, pass: config.pass },
    requireTLS: config.port !== 465,
  });
  const path = input.kind === "invitation" ? "/activate-account" : "/reset-password";
  const url = new URL(path, config.baseUrl);
  url.searchParams.set("token", input.token);
  const isInvitation = input.kind === "invitation";
  const subject = isInvitation ? "Activate your UEMS account" : "Reset your UEMS password";
  const instruction = isInvitation
    ? "Use the secure link below to activate your university account and set your password."
    : "Use the secure link below to choose a new password. If you did not request this, ignore this email.";
  const expiryText = isInvitation ? "24 hours" : "1 hour";
  await transporter.sendMail({
    from: config.from,
    to: input.to,
    subject,
    text: `Hello ${input.fullName},\n\n${instruction}\n\n${url.toString()}\n\nThis link expires in ${expiryText} and can be used only once. UEMS will never ask you to send your password by email.\n`,
    html: `<p>Hello ${escapeHtml(input.fullName)},</p><p>${instruction}</p><p><a href="${escapeHtml(url.toString())}">${isInvitation ? "Activate account" : "Reset password"}</a></p><p>This link expires in ${expiryText} and can be used only once. UEMS will never ask you to send your password by email.</p>`,
  });
}

function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}
