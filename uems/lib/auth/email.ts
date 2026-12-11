import "server-only";
import nodemailer from "nodemailer";

function smtpConfiguration() {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT ?? "587");
  const user = process.env.SMTP_USER;
  const password = process.env.SMTP_PASSWORD;
  const from = process.env.SMTP_FROM?.trim();
  const appUrl = process.env.APP_URL?.trim();

  if (!host || !user || !password || !from || !appUrl) {
    return null;
  }

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("SMTP_PORT must be a valid TCP port.");
  }

  const origin = new URL(appUrl);
  if (process.env.NODE_ENV === "production" && origin.protocol !== "https:") {
    throw new Error("APP_URL must use HTTPS in production.");
  }

  return { host, port, user, password, from, origin };
}

export function isEmailDeliveryConfigured() {
  return smtpConfiguration() !== null;
}

async function sendAccountLink(
  email: string,
  token: string,
  path: "/verify-email" | "/reset-password",
  subject: string,
  message: string,
) {
  const config = smtpConfiguration();
  if (!config) {
    throw new Error("SMTP_HOST, SMTP_USER, SMTP_PASSWORD, SMTP_FROM, and APP_URL are required.");
  }

  const url = new URL(path, config.origin);
  url.searchParams.set("token", token);
  const transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.port === 465,
    auth: { user: config.user, pass: config.password },
  });

  await transporter.sendMail({
    from: config.from,
    to: email,
    subject,
    text: `${message}\n\n${url.toString()}\n\nIf you did not request this, you can ignore this email.`,
    html: `<p>${message}</p><p><a href="${url.toString()}">Continue securely</a></p><p>If you did not request this, you can ignore this email.</p>`,
  });
}

export function sendVerificationEmail(email: string, token: string) {
  return sendAccountLink(
    email,
    token,
    "/verify-email",
    "Verify your ETU Elections account",
    "Confirm your email address to activate your ETU Elections account. This link expires in 24 hours.",
  );
}

export function sendPasswordResetEmail(email: string, token: string) {
  return sendAccountLink(
    email,
    token,
    "/reset-password",
    "Reset your ETU Elections password",
    "Use this one-time link to choose a new password. This link expires in 30 minutes.",
  );
}
