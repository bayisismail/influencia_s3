import { randomUUID } from "node:crypto";

export interface EmailMessage { to: string; subject: string; text: string; html: string }
export type EmailResult = { ok: true } | { ok: false; error: string };

type GoogleTokenResponse = { access_token?: string };

export function emailConfigured(env: Record<string, string | undefined> = process.env) {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && env.GOOGLE_REFRESH_TOKEN && env.EMAIL_FROM);
}

function base64Url(value: string) {
  return Buffer.from(value, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64Body(value: string) {
  return Buffer.from(value, "utf8").toString("base64").replace(/.{1,76}/g, "$&\r\n").trimEnd();
}

function encodeSubject(value: string) {
  if (/[\r\n]/.test(value)) throw new Error("invalid_email_header");
  return /^[\x20-\x7e]*$/.test(value) ? value : `=?UTF-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`;
}

function createRawMessage(message: EmailMessage, from: string) {
  if (/[\r\n]/.test(from)) throw new Error("invalid_email_sender");
  const boundary = `alt_${randomUUID().replace(/-/g, "")}`;
  const raw = [
    `From: ${from}`,
    `To: ${message.to}`,
    `Subject: ${encodeSubject(message.subject)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    base64Body(message.text),
    `--${boundary}`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    base64Body(message.html),
    `--${boundary}--`,
    "",
  ].join("\r\n");
  return base64Url(raw);
}

/** Sends multipart email through Gmail API using a server-side OAuth refresh token. */
export async function sendEmail(
  message: EmailMessage,
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<EmailResult> {
  if (!emailConfigured(env)) return { ok: false, error: "email_not_configured" };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(message.to)) return { ok: false, error: "invalid_recipient" };

  let raw: string;
  try {
    raw = createRawMessage(message, env.EMAIL_FROM!);
  } catch {
    return { ok: false, error: "invalid_email_message" };
  }

  try {
    const tokenResponse = await fetchImpl("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: env.GOOGLE_CLIENT_ID!,
        client_secret: env.GOOGLE_CLIENT_SECRET!,
        refresh_token: env.GOOGLE_REFRESH_TOKEN!,
        grant_type: "refresh_token",
      }),
    });
    if (!tokenResponse.ok) return { ok: false, error: `google_oauth_${tokenResponse.status}` };
    const token = await tokenResponse.json() as GoogleTokenResponse;
    if (!token.access_token) return { ok: false, error: "google_oauth_invalid_response" };

    const response = await fetchImpl("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ raw }),
    });
    return response.ok ? { ok: true } : { ok: false, error: `gmail_provider_${response.status}` };
  } catch {
    return { ok: false, error: "google_mail_network" };
  }
}
