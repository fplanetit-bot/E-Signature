import { Router } from 'express';
import nodemailer from 'nodemailer';
import { getSmtpSettings, saveSmtpSettings, getBrandingSettings, saveBrandingSettings } from '../services/settingsService';

const router = Router();

// GET /api/settings/smtp
router.get('/smtp', (_req, res) => {
  const settings = getSmtpSettings();
  // Never expose the password to the client — mask it
  res.json({ ...settings, smtpPass: settings.smtpPass ? '••••••••' : '' });
});

// PUT /api/settings/smtp
router.put('/smtp', (req, res) => {
  const { smtpHost, smtpPort, smtpUser, smtpPass, smtpFrom, smtpSecure } = req.body;
  // Only update password if a real value was sent (not the masked placeholder)
  const patch: Record<string, string> = { smtpHost, smtpPort, smtpUser, smtpFrom, smtpSecure };
  if (smtpPass && smtpPass !== '••••••••') patch.smtpPass = smtpPass;
  saveSmtpSettings(patch);
  res.json({ ok: true });
});

// POST /api/settings/smtp/test  — sends a test email
router.post('/smtp/test', async (req, res) => {
  const { smtpHost, smtpPort, smtpUser, smtpPass, smtpFrom, smtpSecure, testEmail } = req.body;

  if (!smtpHost || !smtpUser || !smtpPass) {
    res.status(400).json({ error: 'SMTP host, user, and password are required' });
    return;
  }

  try {
    const isSecure = smtpSecure === 'true';
    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: Number(smtpPort) || 587,
      secure: isSecure,
      requireTLS: !isSecure,
      auth: { user: smtpUser, pass: smtpPass },
      tls: { rejectUnauthorized: false },
    });

    await transporter.verify();

    await transporter.sendMail({
      from: smtpFrom || smtpUser,
      to: testEmail || smtpUser,
      subject: 'E-Signature: SMTP Test',
      html: '<p>Your SMTP settings are working correctly. You will now receive signing invitation emails.</p>',
    });

    res.json({ ok: true, message: `Test email sent to ${testEmail || smtpUser}` });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'SMTP test failed' });
  }
});

// GET /api/settings/branding
router.get('/branding', (_req, res) => {
  res.json(getBrandingSettings());
});

// PUT /api/settings/branding
router.put('/branding', (req, res) => {
  const { brandName, brandTagline } = req.body;
  saveBrandingSettings({ brandName, brandTagline });
  res.json({ ok: true });
});

export default router;
