import nodemailer from 'nodemailer';

function getMailConfig() {
  return {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    secure: String(process.env.SMTP_SECURE || 'false').toLowerCase() === 'true',
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.EMAIL_FROM || '',
    appUrl: process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
  };
}

export function isEmailProviderConfigured() {
  const config = getMailConfig();
  return Boolean(config.host && config.port && config.user && config.pass && config.from);
}

function buildTransporter() {
  const config = getMailConfig();

  return nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: {
      user: config.user,
      pass: config.pass,
    },
  });
}

export function buildVerificationLink(plainToken) {
  const config = getMailConfig();
  return `${config.appUrl.replace(/\/$/, '')}/verify-email?token=${encodeURIComponent(plainToken)}`;
}

export async function sendVerificationEmail({ to, username, plainToken }) {
  const verificationLink = buildVerificationLink(plainToken);

  if (!isEmailProviderConfigured()) {
    const error = new Error('SMTP ayarlari eksik.');
    error.statusCode = 500;
    error.debugLink = verificationLink;
    throw error;
  }

  const config = getMailConfig();
  const transporter = buildTransporter();

  const subject = 'AnimoraX e-posta dogrulama';
  const text = [
    `Merhaba ${username || 'AnimoraX kullanicisi'},`,
    '',
    'Hesabini aktif etmek icin asagidaki baglantiya tikla:',
    verificationLink,
    '',
    'Bu baglanti 24 saat gecerlidir.',
  ].join('\n');

  const html = `
    <div style="font-family:Arial,sans-serif;background:#0a0a0a;color:#f2f2f2;padding:24px;border-radius:12px">
      <h2 style="color:#E50914;margin-top:0">AnimoraX Hesap Dogrulama</h2>
      <p>Merhaba <strong>${username || 'AnimoraX kullanicisi'}</strong>,</p>
      <p>Hesabini aktif etmek icin asagidaki butona tikla:</p>
      <p style="margin:24px 0">
        <a href="${verificationLink}" style="display:inline-block;background:#E50914;color:#fff;padding:12px 18px;border-radius:10px;text-decoration:none;font-weight:bold">
          E-postami Dogrula
        </a>
      </p>
      <p style="font-size:12px;color:#b4b4b4">Bu baglanti 24 saat gecerlidir.</p>
    </div>
  `;

  await transporter.sendMail({
    from: config.from,
    to,
    subject,
    text,
    html,
  });

  return verificationLink;
}
