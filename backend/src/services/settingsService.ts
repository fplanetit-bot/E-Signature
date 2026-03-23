import { getDb } from '../config/database';

export type SmtpSettings = {
  smtpHost: string;
  smtpPort: string;
  smtpUser: string;
  smtpPass: string;
  smtpFrom: string;
  smtpSecure: string; // 'true' | 'false'
};

export type BrandingSettings = {
  brandName: string;
  brandTagline: string;
};

const SMTP_KEYS: (keyof SmtpSettings)[] = ['smtpHost', 'smtpPort', 'smtpUser', 'smtpPass', 'smtpFrom', 'smtpSecure'];
const BRAND_KEYS: (keyof BrandingSettings)[] = ['brandName', 'brandTagline'];

function getSetting(key: string): string {
  const db = getDb();
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return (row?.value as string) ?? '';
}

function saveSetting(key: string, value: string): void {
  const db = getDb();
  db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(key, value);
}

export function getSmtpSettings(): SmtpSettings {
  const settings: Partial<SmtpSettings> = {};
  for (const key of SMTP_KEYS) settings[key] = getSetting(key);
  return settings as SmtpSettings;
}

export function saveSmtpSettings(data: Partial<SmtpSettings>): void {
  for (const key of SMTP_KEYS) {
    if (data[key] !== undefined) saveSetting(key, data[key]!);
  }
}

export function getBrandingSettings(): BrandingSettings {
  return {
    brandName: getSetting('brandName') || 'E-Signature Platform',
    brandTagline: getSetting('brandTagline') || 'Manage and track your signature workflows',
  };
}

export function saveBrandingSettings(data: Partial<BrandingSettings>): void {
  for (const key of BRAND_KEYS) {
    if (data[key] !== undefined) saveSetting(key, data[key]!);
  }
}
