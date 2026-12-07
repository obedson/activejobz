import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { ApiError } from './ApiError.js';

function isResendConfigured(): boolean {
  return env.email.provider === 'resend' && Boolean(env.email.resendApiKey);
}

function isSmtpConfigured(): boolean {
  const smtp = env.email.smtp;
  return env.email.provider === 'smtp' && Boolean(smtp.host && smtp.port && smtp.user && smtp.password && smtp.fromAddress);
}

export function isEmailConfigured(): boolean {
  return isResendConfigured() || isSmtpConfigured();
}

function senderAddress(): string {
  if (env.email.provider === 'smtp') {
    return env.email.smtp.fromAddress || env.email.from;
  }
  return env.email.from;
}

interface PasswordResetEmailInput {
  to: string;
  firstName: string;
  resetUrl: string;
  ttlMinutes: number;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderResetEmail(firstName: string, resetUrl: string, ttlMinutes: number): { text: string; html: string } {
  const safeName = escapeHtml(firstName || 'there');
  const safeUrl = escapeHtml(resetUrl);
  const text = [
    `Hi ${firstName || 'there'},`,
    '',
    'We received a request to reset your Active Jobz password.',
    `Use this link within ${ttlMinutes} minutes to set a new password:`,
    resetUrl,
    '',
    'If you did not request this, you can safely ignore this email.',
  ].join('\n');

  const html = `
    <div style="font-family: Inter, Arial, sans-serif; color: #1f2937; max-width: 520px; margin: 0 auto; padding: 24px;">
      <h2 style="margin: 0 0 12px; font-size: 20px;">Reset your password</h2>
      <p style="margin: 0 0 16px; line-height: 1.5;">Hi ${safeName},</p>
      <p style="margin: 0 0 20px; line-height: 1.5;">
        We received a request to reset your Active Jobz password. Click the button below within ${ttlMinutes} minutes to choose a new password.
      </p>
      <p style="margin: 0 0 24px;">
        <a href="${safeUrl}" style="display: inline-block; background: #0f62fe; color: #ffffff; text-decoration: none; font-weight: 600; padding: 12px 20px; border-radius: 8px;">
          Reset password
        </a>
      </p>
      <p style="margin: 0 0 8px; font-size: 13px; color: #4b5563;">
        If the button does not work, copy and paste this link into your browser:
      </p>
      <p style="margin: 0 0 20px; font-size: 13px; word-break: break-all; color: #2563eb;">${safeUrl}</p>
      <p style="margin: 0; font-size: 12px; color: #6b7280;">
        If you did not request a password reset, you can safely ignore this email.
      </p>
    </div>
  `;

  return { text, html };
}

async function sendViaResend(to: string, subject: string, text: string, html: string): Promise<void> {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.email.resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: senderAddress(), to: [to], subject, text, html }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`Resend failed (${response.status}): ${body}`);
  }
}

async function sendViaSmtp(to: string, subject: string, text: string, html: string): Promise<void> {
  const smtp = env.email.smtp;
  const transport = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: smtp.port === 465,
    auth: { user: smtp.user, pass: smtp.password },
  });

  try {
    await transport.sendMail({ from: senderAddress(), to, subject, text, html });
  } finally {
    transport.close();
  }
}

export async function sendPasswordResetEmail(input: PasswordResetEmailInput): Promise<void> {
  if (!isEmailConfigured()) {
    if (env.isProduction) {
      // Never leak a reset link in a production response, and never silently
      // pretend an email was sent. Surface a clear operational error instead.
      console.error(`[mailer] No email provider configured for ${env.email.provider}; cannot send password reset email.`);
      throw new ApiError(503, 'Password reset email is not configured on this server. Please contact support.');
    }
    console.log(`[auth] Password reset link for ${input.to} (expires in ${input.ttlMinutes}m): ${input.resetUrl}`);
    return;
  }

  const { text, html } = renderResetEmail(input.firstName, input.resetUrl, input.ttlMinutes);
  const subject = 'Reset your Active Jobz password';

  if (env.email.provider === 'smtp') {
    await sendViaSmtp(input.to, subject, text, html);
    return;
  }
  await sendViaResend(input.to, subject, text, html);
}