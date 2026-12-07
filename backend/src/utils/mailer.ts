import { env } from '../config/env.js';
import { ApiError } from './ApiError.js';

export function isEmailConfigured(): boolean {
  return Boolean(env.email.resendApiKey);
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

export async function sendPasswordResetEmail(input: PasswordResetEmailInput): Promise<void> {
  if (!isEmailConfigured()) {
    console.log(`[auth] Password reset link for ${input.to} (expires in ${input.ttlMinutes}m): ${input.resetUrl}`);
    return;
  }

  const safeName = escapeHtml(input.firstName || 'there');
  const safeUrl = escapeHtml(input.resetUrl);
  const subject = 'Reset your Active Jobz password';
  const text = [
    `Hi ${input.firstName || 'there'},`,
    '',
    'We received a request to reset your Active Jobz password.',
    `Use this link within ${input.ttlMinutes} minutes to set a new password:`,
    input.resetUrl,
    '',
    'If you did not request this, you can safely ignore this email.',
  ].join('\n');

  const html = `
    <div style="font-family: Inter, Arial, sans-serif; color: #1f2937; max-width: 520px; margin: 0 auto; padding: 24px;">
      <h2 style="margin: 0 0 12px; font-size: 20px;">Reset your password</h2>
      <p style="margin: 0 0 16px; line-height: 1.5;">Hi ${safeName},</p>
      <p style="margin: 0 0 20px; line-height: 1.5;">
        We received a request to reset your Active Jobz password. Click the button below within ${input.ttlMinutes} minutes to choose a new password.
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

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.email.resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env.email.from,
      to: [input.to],
      subject,
      text,
      html,
    }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    console.error(`[mailer] Resend failed (${response.status}): ${body}`);
    throw new ApiError(502, 'Unable to send password reset email right now. Please try again later.');
  }
}
