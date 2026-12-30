import crypto from "node:crypto";
import nodemailer, { type Transporter } from "nodemailer";
import type { AppConfig } from "../config.js";

export interface OutgoingEmail {
  to: string;
  subject: string;
  text: string;
  html: string;
  actionUrl?: string;
  kind?: "verify_email" | "password_reset" | "system";
}

export interface DevOutboxMessage {
  id: string;
  to: string;
  from: string;
  subject: string;
  text: string;
  actionUrl: string | null;
  kind: string;
  sentAt: string;
}

export class MailUnavailableError extends Error {
  public readonly code = "MAIL_PROVIDER_UNAVAILABLE";
  constructor(message = "Transactional email provider is not configured on this server.") {
    super(message);
    this.name = "MailUnavailableError";
  }
}

export interface MailService {
  readonly mode: AppConfig["mailProvider"];
  send(msg: OutgoingEmail): Promise<{ delivered: boolean; mode: AppConfig["mailProvider"]; messageId?: string }>;
  listDevOutbox(): DevOutboxMessage[];
}

export type SmtpTransporterLike = Pick<Transporter, "sendMail">;

export function createMailService(
  config: AppConfig,
  fetchImpl: typeof fetch = fetch,
  smtpTransporter?: SmtpTransporterLike,
): MailService {
  const devOutbox: DevOutboxMessage[] = [];
  let cachedTransporter: SmtpTransporterLike | null = smtpTransporter ?? null;

  function getSmtpTransporter(): SmtpTransporterLike {
    if (cachedTransporter) return cachedTransporter;
    if (!config.smtpHost || !config.smtpUser || !config.smtpPass) {
      throw new MailUnavailableError(
        "SMTP is not fully configured (set SMTP_HOST, SMTP_USER, and SMTP_PASS).",
      );
    }
    cachedTransporter = nodemailer.createTransport({
      host: config.smtpHost,
      port: config.smtpPort,
      secure: config.smtpSecure,
      auth: {
        user: config.smtpUser,
        pass: config.smtpPass,
      },
    });
    return cachedTransporter;
  }

  return {
    mode: config.mailProvider,

    async send(msg) {
      if (config.mailProvider === "smtp") {
        const transporter = getSmtpTransporter();
        const info = await transporter.sendMail({
          from: config.mailFrom,
          to: msg.to,
          subject: msg.subject,
          text: msg.text,
          html: msg.html,
        });
        return {
          delivered: true,
          mode: "smtp",
          messageId: typeof info.messageId === "string" ? info.messageId : undefined,
        };
      }

      if (config.mailProvider === "resend") {
        if (!config.resendApiKey) {
          throw new MailUnavailableError("RESEND_API_KEY is not configured.");
        }
        const res = await fetchImpl("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${config.resendApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: config.mailFrom,
            to: [msg.to],
            subject: msg.subject,
            text: msg.text,
            html: msg.html,
          }),
        });
        if (!res.ok) {
          const detail = await res.text().catch(() => "");
          throw new Error(`Mail provider rejected request (${res.status}): ${detail.slice(0, 200)}`);
        }
        const data = (await res.json().catch(() => ({}))) as { id?: string };
        return { delivered: true, mode: "resend", messageId: data.id };
      }

      if (config.mailProvider === "dev_outbox" && config.nodeEnv !== "production") {
        const entry: DevOutboxMessage = {
          id: crypto.randomUUID(),
          to: msg.to,
          from: config.mailFrom,
          subject: msg.subject,
          text: msg.text,
          actionUrl: msg.actionUrl ?? null,
          kind: msg.kind ?? "system",
          sentAt: new Date().toISOString(),
        };
        devOutbox.unshift(entry);
        if (devOutbox.length > 50) devOutbox.pop();
        return { delivered: true, mode: "dev_outbox", messageId: entry.id };
      }

      throw new MailUnavailableError();
    },

    listDevOutbox() {
      if (config.nodeEnv === "production" || config.mailProvider !== "dev_outbox") {
        return [];
      }
      return [...devOutbox];
    },
  };
}

export function buildVerificationEmail(to: string, displayName: string, verifyUrl: string): OutgoingEmail {
  const safeName = displayName.replace(/[<>&]/g, "");
  return {
    to,
    subject: "Verify your AgentMesh email address",
    kind: "verify_email",
    actionUrl: verifyUrl,
    text: `Hi ${safeName},\n\nConfirm your email address for AgentMesh by opening this link (valid for 24 hours):\n${verifyUrl}\n\nIf you did not create this account, you can ignore this message.`,
    html: `<p>Hi ${safeName},</p><p>Confirm your email address for <strong>AgentMesh</strong> by clicking the link below (valid for 24 hours):</p><p><a href="${verifyUrl}">Verify email address</a></p><p style="color:#666;font-size:12px">If you did not create this account, you can safely ignore this message.</p>`,
  };
}

export function buildPasswordResetEmail(to: string, displayName: string, resetUrl: string): OutgoingEmail {
  const safeName = displayName.replace(/[<>&]/g, "");
  return {
    to,
    subject: "Reset your AgentMesh password",
    kind: "password_reset",
    actionUrl: resetUrl,
    text: `Hi ${safeName},\n\nWe received a request to reset your AgentMesh password. Open this link within 60 minutes to choose a new password:\n${resetUrl}\n\nIf you did not request this, you can safely ignore this email.`,
    html: `<p>Hi ${safeName},</p><p>We received a request to reset your <strong>AgentMesh</strong> password. Click below within 60 minutes to set a new password:</p><p><a href="${resetUrl}">Reset password</a></p><p style="color:#666;font-size:12px">If you did not request this, you can safely ignore this email.</p>`,
  };
}
