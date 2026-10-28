/**
 * Notification Service
 * Encapsulates communications (Transactional Emails, SMS).
 * - Option B (Active): Generated credentials and notifications are logged and returned in API responses.
 * - Option A (Designed & Ready): When SMTP credentials (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS) are added to .env,
 *   it seamlessly dispatches emails via Nodemailer without requiring code refactoring.
 */

class NotificationService {
  constructor() {
    this.mailer = null;
    this.initMailer();
  }

  initMailer() {
    const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
    if (SMTP_HOST && SMTP_USER && SMTP_PASS) {
      try {
        // Dynamic require so missing nodemailer won't fail startup if not installed yet
        const nodemailer = require('nodemailer');
        this.mailer = nodemailer.createTransport({
          host: SMTP_HOST,
          port: Number(SMTP_PORT) || 587,
          secure: Number(SMTP_PORT) === 465,
          auth: {
            user: SMTP_USER,
            pass: SMTP_PASS,
          },
        });
        console.log('[NotificationService] SMTP mailer initialized successfully');
      } catch (err) {
        console.warn('[NotificationService] Nodemailer not available or failed initialization:', err.message);
      }
    }
  }

  /**
   * Dispatch credentials for newly created administrative / receptionist staff
   */
  async sendAdminWelcomeEmail({ email, name, adminId, tempPassword }) {
    const subject = 'Your MediNova Staff Receptionist Account Credentials';
    const text = `Hello ${name},\n\nYour MediNova administrator/receptionist account has been created.\n\nAdmin ID: ${adminId}\nEmail: ${email}\nTemporary Password: ${tempPassword}\n\nPlease log in at the hospital portal and update your temporary password immediately.\n\nWarm regards,\nMediNova Hospital Administration`;

    if (this.mailer) {
      try {
        const info = await this.mailer.sendMail({
          from: process.env.SMTP_FROM || '"MediNova Administration" <noreply@medinova.com>',
          to: email,
          subject,
          text,
        });
        console.log(`[NotificationService] Welcome email sent to ${email} (MessageId: ${info.messageId})`);
        return { sent: true, mode: 'SMTP', messageId: info.messageId };
      } catch (err) {
        console.error(`[NotificationService] Failed to send email to ${email}:`, err.message);
      }
    }

    // Option B Active: Structured logging for local development, demo, and audit trail
    console.log(`[NotificationService: Option B Active] Credentials generated for ${name} (${email}): Admin ID = ${adminId}`);
    return { sent: false, mode: 'OnScreenOnly' };
  }
}

module.exports = new NotificationService();
