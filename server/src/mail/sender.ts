import nodemailer from 'nodemailer';
import { getDb } from '../db/connection.js';
import { logger } from '../logger.js';
import { CONFIG_KEYS } from '../../../shared/fields.js';

function getSmtpConfig(): {
  host: string;
  port: number;
  user: string;
  pass: string;
  secure: boolean;
} | null {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT key, value FROM config WHERE key IN (?, ?, ?, ?, ?)`,
    )
    .all(
      CONFIG_KEYS.SMTP_HOST,
      CONFIG_KEYS.SMTP_PORT,
      CONFIG_KEYS.SMTP_USER,
      CONFIG_KEYS.SMTP_PASS,
      CONFIG_KEYS.SMTP_SSL,
    ) as { key: string; value: string }[];

  const cfg: Record<string, string> = {};
  for (const r of rows) cfg[r.key] = r.value;

  if (!cfg[CONFIG_KEYS.SMTP_HOST] || !cfg[CONFIG_KEYS.SMTP_USER]) return null;

  const port = parseInt(cfg[CONFIG_KEYS.SMTP_PORT] || '465');
  return {
    host: cfg[CONFIG_KEYS.SMTP_HOST],
    port,
    user: cfg[CONFIG_KEYS.SMTP_USER],
    pass: cfg[CONFIG_KEYS.SMTP_PASS] || '',
    secure: cfg[CONFIG_KEYS.SMTP_SSL] === '1' || port === 465,
  };
}

export async function sendEmail(
  to: string[],
  subject: string,
  html: string,
): Promise<boolean> {
  const smtp = getSmtpConfig();
  if (!smtp) {
    logger.warn('SMTP not configured, skipping email send');
    return false;
  }

  try {
    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: { user: smtp.user, pass: smtp.pass },
    });

    await transporter.sendMail({
      from: smtp.user,
      to: to.join(', '),
      subject,
      html,
    });

    logger.info(`Email sent to ${to.length} recipients`);
    return true;
  } catch (err) {
    logger.error(`Email send failed: ${err}`);
    return false;
  }
}

export async function sendTestEmail(
  to: string[],
  subject: string,
  body: string,
): Promise<{ success: boolean; error?: string }> {
  const smtp = getSmtpConfig();
  if (!smtp) return { success: false, error: 'SMTP 未配置' };

  try {
    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: { user: smtp.user, pass: smtp.pass },
    });

    await transporter.sendMail({
      from: smtp.user,
      to: to.join(', '),
      subject,
      html: `<p>${body}</p>`,
    });

    return { success: true };
  } catch (err: unknown) {
    return { success: false, error: (err as Error).message };
  }
}
