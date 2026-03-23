import nodemailer from 'nodemailer';
import { getSmtpSettings } from './settingsService';

function buildTransporter(): nodemailer.Transporter | null {
  // Priority: DB settings → env vars
  const db = getSmtpSettings();
  const host = db.smtpHost || process.env.SMTP_HOST;
  const port = Number(db.smtpPort || process.env.SMTP_PORT) || 587;
  const user = db.smtpUser || process.env.SMTP_USER;
  const pass = db.smtpPass || process.env.SMTP_PASS;
  const secure = db.smtpSecure === 'true';

  if (!host || !user || !pass) return null;

  return nodemailer.createTransport({
    host,
    port,
    secure,
    requireTLS: !secure,
    auth: { user, pass },
    tls: { rejectUnauthorized: false },
  });
}

export async function sendSigningInvite(
  signerName: string,
  signerEmail: string,
  documentTitle: string,
  token: string,
  ownerEmail: string,
  customMessage?: string
): Promise<void> {
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
  const signingUrl = `${frontendUrl}/sign/${token}`;

  const realTransporter = buildTransporter();

  if (realTransporter) {
    const db = getSmtpSettings();
    const fromAddr = db.smtpFrom || process.env.SMTP_FROM || ownerEmail;
    const brandName = (await import('./settingsService')).getBrandingSettings().brandName || 'E-Signature';
    const from = `"${brandName}" <${fromAddr}>`;
    await realTransporter.sendMail({
      from,
      to: signerEmail,
      replyTo: ownerEmail,
      subject: `Signature requested: ${documentTitle}`,
      text: emailText(signerName, documentTitle, signingUrl, ownerEmail, customMessage),
      html: emailHtml(signerName, documentTitle, signingUrl, ownerEmail, customMessage, brandName),
    });
    console.log(`[Email] Invitation sent to ${signerEmail}`);
  } else {
    // Ethereal fallback for development
    const testAccount = await nodemailer.createTestAccount();
    const fallback = nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      auth: { user: testAccount.user, pass: testAccount.pass },
    });
    const info = await fallback.sendMail({
      from: ownerEmail,
      to: signerEmail,
      subject: `Please sign: ${documentTitle}`,
      html: emailHtml(signerName, documentTitle, signingUrl, ownerEmail, customMessage),
    });
    console.log('[Email] No SMTP configured — using Ethereal test account');
    console.log('[Email] Preview URL:', nodemailer.getTestMessageUrl(info));
  }
}

export async function sendSignerStatusNotification(
  ownerEmail: string,
  signerName: string,
  documentTitle: string,
  documentId: string,
  signedCount: number,
  totalSigners: number
): Promise<void> {
  const transporter = buildTransporter();
  if (!transporter) return;

  const { getBrandingSettings } = await import('./settingsService');
  const brandName = getBrandingSettings().brandName || 'E-Signature';
  const fromAddr = getSmtpSettings().smtpFrom || process.env.SMTP_FROM || ownerEmail;
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
  const docUrl = `${frontendUrl}/documents/${documentId}`;
  const allDone = signedCount >= totalSigners;

  await transporter.sendMail({
    from: `"${brandName}" <${fromAddr}>`,
    to: ownerEmail,
    subject: allDone
      ? `✅ All signatures complete: ${documentTitle}`
      : `✍️ ${signerName} has signed (${signedCount}/${totalSigners}): ${documentTitle}`,
    text: allDone
      ? `All ${totalSigners} signer(s) have signed "${documentTitle}". Download it here: ${docUrl}`
      : `${signerName} has signed "${documentTitle}" (${signedCount} of ${totalSigners} complete). View: ${docUrl}`,
    html: signerStatusHtml(ownerEmail, signerName, documentTitle, docUrl, signedCount, totalSigners, brandName),
  });

  console.log(`[Email] Status notification sent to ${ownerEmail} — ${signedCount}/${totalSigners} signed`);
}

export async function sendCompletionNotification(
  ownerEmail: string,
  documentTitle: string,
  documentId: string
): Promise<void> {
  const transporter = buildTransporter();
  if (!transporter) return;

  const { getBrandingSettings } = await import('./settingsService');
  const brandName = getBrandingSettings().brandName || 'E-Signature';
  const fromAddr = getSmtpSettings().smtpFrom || process.env.SMTP_FROM || ownerEmail;
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
  const docUrl = `${frontendUrl}/documents/${documentId}`;
  const backendUrl = process.env.BACKEND_URL || frontendUrl.replace('5173', '3001');
  const downloadUrl = `${backendUrl}/api/documents/${documentId}/download/signed`;

  await transporter.sendMail({
    from: `"${brandName}" <${fromAddr}>`,
    to: ownerEmail,
    subject: `✅ Document fully signed & ready: ${documentTitle}`,
    text: `All signers have completed "${documentTitle}". Download the signed document: ${downloadUrl}\n\nOr view it on the platform: ${docUrl}`,
    html: completionHtml(ownerEmail, documentTitle, docUrl, downloadUrl, brandName),
  });

  console.log(`[Email] Completion notification sent to ${ownerEmail}`);
}

export async function sendRejectionNotification(
  ownerEmail: string,
  signerName: string,
  documentTitle: string,
  documentId: string,
  reason?: string
): Promise<void> {
  const transporter = buildTransporter();
  if (!transporter) return;

  const { getBrandingSettings } = await import('./settingsService');
  const brandName = getBrandingSettings().brandName || 'E-Signature';
  const fromAddr = getSmtpSettings().smtpFrom || process.env.SMTP_FROM || ownerEmail;
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
  const docUrl = `${frontendUrl}/documents/${documentId}`;

  await transporter.sendMail({
    from: `"${brandName}" <${fromAddr}>`,
    to: ownerEmail,
    subject: `❌ Document rejected by ${signerName}: ${documentTitle}`,
    text: `${signerName} has rejected your document "${documentTitle}".${reason ? `\nReason: ${reason}` : ''}\nView the document: ${docUrl}`,
    html: rejectionHtml(ownerEmail, signerName, documentTitle, docUrl, brandName, reason),
  });
  console.log(`[Email] Rejection notification sent to ${ownerEmail}`);
}

export async function sendCancellationNotification(
  signerName: string,
  signerEmail: string,
  documentTitle: string,
  ownerEmail: string
): Promise<void> {
  const transporter = buildTransporter();
  if (!transporter) return;

  const { getBrandingSettings } = await import('./settingsService');
  const brandName = getBrandingSettings().brandName || 'E-Signature';
  const fromAddr = getSmtpSettings().smtpFrom || process.env.SMTP_FROM || ownerEmail;

  await transporter.sendMail({
    from: `"${brandName}" <${fromAddr}>`,
    to: signerEmail,
    replyTo: ownerEmail,
    subject: `Document signing cancelled: ${documentTitle}`,
    text: `Hi ${signerName},\n\nThe document "${documentTitle}" signing request has been cancelled by the document owner (${ownerEmail}).\n\nNo further action is required on your part.`,
    html: cancellationHtml(signerName, documentTitle, ownerEmail, brandName),
  });
  console.log(`[Email] Cancellation notification sent to ${signerEmail}`);
}

function rejectionHtml(
  ownerEmail: string,
  signerName: string,
  documentTitle: string,
  docUrl: string,
  brandName: string,
  reason?: string
): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:32px 16px">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:8px;overflow:hidden;max-width:600px;width:100%">
        <tr>
          <td style="background:#dc2626;padding:24px 32px">
            <p style="margin:0;color:#ffffff;font-size:20px;font-weight:bold">${brandName}</p>
            <p style="margin:4px 0 0;color:#fecaca;font-size:13px">❌ Document Rejected</p>
          </td>
        </tr>
        <tr>
          <td style="padding:32px">
            <p style="margin:0 0 16px;color:#111827;font-size:16px">Hi <strong>${ownerEmail}</strong>,</p>
            <p style="margin:0 0 16px;color:#374151;font-size:15px;line-height:1.6">
              <strong>${signerName}</strong> has <strong style="color:#dc2626">rejected</strong> your document:
            </p>
            <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:6px;padding:16px;margin:0 0 ${reason ? '16px' : '24px'}">
              <p style="margin:0;color:#111827;font-size:15px;font-weight:600">${documentTitle}</p>
              <p style="margin:6px 0 0;color:#dc2626;font-size:13px">❌ Rejected by ${signerName}</p>
            </div>
            ${reason ? `<div style="background:#f9fafb;border-left:3px solid #dc2626;padding:12px 16px;margin:0 0 24px"><p style="margin:0;color:#4b5563;font-size:14px"><strong>Reason:</strong> ${reason}</p></div>` : ''}
            <table cellpadding="0" cellspacing="0" style="margin:0 0 16px">
              <tr>
                <td style="background:#dc2626;border-radius:6px;padding:12px 24px">
                  <a href="${docUrl}" style="color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;display:block">View Document →</a>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="background:#f9fafb;border-top:1px solid #e5e7eb;padding:16px 32px">
            <p style="margin:0;color:#9ca3af;font-size:12px">This is an automated notification from ${brandName}.</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function cancellationHtml(
  signerName: string,
  documentTitle: string,
  ownerEmail: string,
  brandName: string
): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:32px 16px">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:8px;overflow:hidden;max-width:600px;width:100%">
        <tr>
          <td style="background:#6b7280;padding:24px 32px">
            <p style="margin:0;color:#ffffff;font-size:20px;font-weight:bold">${brandName}</p>
            <p style="margin:4px 0 0;color:#e5e7eb;font-size:13px">⛔ Signing Request Cancelled</p>
          </td>
        </tr>
        <tr>
          <td style="padding:32px">
            <p style="margin:0 0 16px;color:#111827;font-size:16px">Hi <strong>${signerName}</strong>,</p>
            <p style="margin:0 0 16px;color:#374151;font-size:15px;line-height:1.6">
              The signing request for the following document has been <strong>cancelled</strong> by the document owner.
            </p>
            <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:6px;padding:16px;margin:0 0 24px">
              <p style="margin:0;color:#111827;font-size:15px;font-weight:600">${documentTitle}</p>
              <p style="margin:6px 0 0;color:#6b7280;font-size:13px">⛔ Signing request cancelled</p>
            </div>
            <p style="margin:0;color:#6b7280;font-size:14px;line-height:1.6">
              No further action is required from you. If you have questions, contact <strong>${ownerEmail}</strong>.
            </p>
          </td>
        </tr>
        <tr>
          <td style="background:#f9fafb;border-top:1px solid #e5e7eb;padding:16px 32px">
            <p style="margin:0;color:#9ca3af;font-size:12px">This is an automated notification from ${brandName}.</p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function emailText(
  signerName: string,
  documentTitle: string,
  signingUrl: string,
  ownerEmail: string,
  customMessage?: string
): string {
  return [
    `Hi ${signerName},`,
    '',
    `${ownerEmail} has requested your signature on: "${documentTitle}"`,
    customMessage ? `\nMessage: ${customMessage}\n` : '',
    `Sign here: ${signingUrl}`,
    '',
    'This link expires in 7 days.',
    `Questions? Contact ${ownerEmail}`,
  ].join('\n');
}

function emailHtml(
  signerName: string,
  documentTitle: string,
  signingUrl: string,
  ownerEmail: string,
  customMessage?: string,
  brandName = 'E-Signature'
): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:32px 16px">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:8px;overflow:hidden;max-width:600px;width:100%">
        <!-- Header -->
        <tr>
          <td style="background:#2563eb;padding:24px 32px">
            <p style="margin:0;color:#ffffff;font-size:20px;font-weight:bold">${brandName}</p>
            <p style="margin:4px 0 0;color:#bfdbfe;font-size:13px">Document Signature Request</p>
          </td>
        </tr>
        <!-- Body -->
        <tr>
          <td style="padding:32px">
            <p style="margin:0 0 16px;color:#111827;font-size:16px">Hi <strong>${signerName}</strong>,</p>
            <p style="margin:0 0 16px;color:#374151;font-size:15px;line-height:1.6">
              <strong>${ownerEmail}</strong> has requested your electronic signature on the following document:
            </p>
            <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:6px;padding:16px;margin:0 0 24px">
              <p style="margin:0;color:#111827;font-size:15px;font-weight:600">${documentTitle}</p>
            </div>
            ${customMessage ? `<p style="margin:0 0 24px;color:#4b5563;font-size:14px;font-style:italic;border-left:3px solid #2563eb;padding-left:12px">${customMessage}</p>` : ''}
            <table cellpadding="0" cellspacing="0" style="margin:0 0 24px">
              <tr>
                <td style="background:#2563eb;border-radius:6px;padding:14px 28px">
                  <a href="${signingUrl}" style="color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;display:block">
                    Review &amp; Sign Document →
                  </a>
                </td>
              </tr>
            </table>
            <p style="margin:0;color:#6b7280;font-size:13px;line-height:1.6">
              Or copy this link into your browser:<br>
              <span style="color:#2563eb;word-break:break-all">${signingUrl}</span>
            </p>
          </td>
        </tr>
        <!-- Footer -->
        <tr>
          <td style="background:#f9fafb;border-top:1px solid #e5e7eb;padding:20px 32px">
            <p style="margin:0;color:#9ca3af;font-size:12px;line-height:1.6">
              This signing link expires in 7 days. If you have questions, reply to this email or contact <strong>${ownerEmail}</strong>.<br>
              You received this email because ${ownerEmail} added you as a signer. If this was a mistake, you can safely ignore it.
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function signerStatusHtml(
  ownerEmail: string,
  signerName: string,
  documentTitle: string,
  docUrl: string,
  signedCount: number,
  totalSigners: number,
  brandName: string
): string {
  const allDone = signedCount >= totalSigners;
  const progressPct = Math.round((signedCount / totalSigners) * 100);
  const headerColor = allDone ? '#16a34a' : '#2563eb';
  const headerSub = allDone ? 'All signatures complete!' : `${signedCount} of ${totalSigners} signers have signed`;

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:32px 16px">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:8px;overflow:hidden;max-width:600px;width:100%">
        <tr>
          <td style="background:${headerColor};padding:24px 32px">
            <p style="margin:0;color:#ffffff;font-size:20px;font-weight:bold">${brandName}</p>
            <p style="margin:4px 0 0;color:#bbf7d0;font-size:13px">${headerSub}</p>
          </td>
        </tr>
        <tr>
          <td style="padding:32px">
            <p style="margin:0 0 16px;color:#111827;font-size:16px">Hi <strong>${ownerEmail}</strong>,</p>
            <p style="margin:0 0 16px;color:#374151;font-size:15px;line-height:1.6">
              <strong>${signerName}</strong> has signed your document.
            </p>
            <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:6px;padding:16px;margin:0 0 20px">
              <p style="margin:0 0 12px;color:#111827;font-size:15px;font-weight:600">${documentTitle}</p>
              <!-- Progress bar -->
              <p style="margin:0 0 6px;color:#6b7280;font-size:13px">Signing progress: ${signedCount}/${totalSigners}</p>
              <div style="background:#e5e7eb;border-radius:9999px;height:8px;overflow:hidden">
                <div style="background:${headerColor};height:8px;width:${progressPct}%;border-radius:9999px"></div>
              </div>
            </div>
            <table cellpadding="0" cellspacing="0" style="margin:0 0 16px">
              <tr>
                <td style="background:${headerColor};border-radius:6px;padding:12px 24px">
                  <a href="${docUrl}" style="color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;display:block">
                    View Document →
                  </a>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="background:#f9fafb;border-top:1px solid #e5e7eb;padding:16px 32px">
            <p style="margin:0;color:#9ca3af;font-size:12px">
              You are receiving this because you are the document owner. This is an automated notification from ${brandName}.
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

function completionHtml(
  ownerEmail: string,
  documentTitle: string,
  docUrl: string,
  downloadUrl: string,
  brandName: string
): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:32px 16px">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:8px;overflow:hidden;max-width:600px;width:100%">
        <tr>
          <td style="background:#16a34a;padding:24px 32px">
            <p style="margin:0;color:#ffffff;font-size:20px;font-weight:bold">${brandName}</p>
            <p style="margin:4px 0 0;color:#bbf7d0;font-size:13px">✅ Document fully signed — ready to download</p>
          </td>
        </tr>
        <tr>
          <td style="padding:32px">
            <p style="margin:0 0 16px;color:#111827;font-size:16px">Hi <strong>${ownerEmail}</strong>,</p>
            <p style="margin:0 0 16px;color:#374151;font-size:15px;line-height:1.6">
              All signers have completed signing your document. The signed copy is ready for download.
            </p>
            <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:6px;padding:16px;margin:0 0 24px">
              <p style="margin:0;color:#111827;font-size:15px;font-weight:600">${documentTitle}</p>
              <p style="margin:6px 0 0;color:#16a34a;font-size:13px">✅ All signatures collected</p>
            </div>
            <!-- Download button -->
            <table cellpadding="0" cellspacing="0" style="margin:0 0 12px">
              <tr>
                <td style="background:#16a34a;border-radius:6px;padding:14px 28px">
                  <a href="${downloadUrl}" style="color:#ffffff;text-decoration:none;font-size:15px;font-weight:600;display:block">
                    ⬇ Download Signed Document
                  </a>
                </td>
              </tr>
            </table>
            <!-- View button -->
            <table cellpadding="0" cellspacing="0" style="margin:0 0 24px">
              <tr>
                <td style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:6px;padding:12px 24px">
                  <a href="${docUrl}" style="color:#374151;text-decoration:none;font-size:14px;display:block">
                    View on ${brandName} Platform →
                  </a>
                </td>
              </tr>
            </table>
            <p style="margin:0;color:#6b7280;font-size:13px;line-height:1.6">
              Or copy this link:<br>
              <span style="color:#16a34a;word-break:break-all">${downloadUrl}</span>
            </p>
          </td>
        </tr>
        <tr>
          <td style="background:#f9fafb;border-top:1px solid #e5e7eb;padding:16px 32px">
            <p style="margin:0;color:#9ca3af;font-size:12px">
              This is an automated notification from ${brandName}. The signed document is securely stored on the platform.
            </p>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}
