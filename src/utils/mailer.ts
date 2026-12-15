import { Resend } from 'resend';
import { logger } from './logger';

export interface SendMailOptions {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
}

const DEFAULT_EMAIL_FROM = 'Growth Tour <onboarding@resend.dev>';

let cachedClient: Resend | null = null;
let warnedMissingConfig = false;

const getResendClient = (): Resend | null => {
  if (cachedClient) {
    return cachedClient;
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    if (!warnedMissingConfig) {
      logger.warn(
        'RESEND_API_KEY is not configured. Outgoing emails will be skipped safely.'
      );
      warnedMissingConfig = true;
    }
    return null;
  }

  cachedClient = new Resend(apiKey);
  return cachedClient;
};

export const sendMail = async (options: SendMailOptions): Promise<boolean> => {
  const client = getResendClient();
  if (!client) {
    logger.warn(
      { to: options.to, subject: options.subject },
      'Email skipped: RESEND_API_KEY not configured'
    );
    return false;
  }

  const from = process.env.EMAIL_FROM?.trim() || DEFAULT_EMAIL_FROM;

  try {
    const { data, error } = await client.emails.send({
      from,
      to: options.to,
      subject: options.subject,
      html: options.html,
      text: options.text,
      replyTo: options.replyTo,
    });

    if (error) {
      logger.error(
        { err: error, to: options.to, subject: options.subject },
        'Resend API rejected email'
      );
      return false;
    }

    logger.info({ id: data?.id, to: options.to, subject: options.subject }, 'Email sent via Resend');
    return true;
  } catch (err) {
    logger.error({ err, to: options.to, subject: options.subject }, 'Failed to send email via Resend');
    return false;
  }
};
