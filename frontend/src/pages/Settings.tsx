import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { settingsApi, type SmtpSettings, type BrandingSettings } from '../api/settings';
import { Spinner } from '../components/common/Spinner';

const PRESETS = [
  { label: 'Gmail',   host: 'smtp.gmail.com',     port: '587', secure: 'false' },
  { label: 'Outlook', host: 'smtp.office365.com',  port: '587', secure: 'false' },
  { label: 'Yahoo',   host: 'smtp.mail.yahoo.com', port: '587', secure: 'false' },
  { label: 'Custom',  host: '',                    port: '587', secure: 'false' },
];

const EMPTY: SmtpSettings = {
  smtpHost: '', smtpPort: '587', smtpUser: '',
  smtpPass: '', smtpFrom: '', smtpSecure: 'false',
};

const EMPTY_BRAND: BrandingSettings = { brandName: '', brandTagline: '' };

export function Settings() {
  const [form, setForm]         = useState<SmtpSettings>(EMPTY);
  const [brand, setBrand]       = useState<BrandingSettings>(EMPTY_BRAND);
  const [testEmail, setTestEmail] = useState('');
  const [loading, setLoading]   = useState(true);
  const [saving, setSaving]     = useState(false);
  const [savingBrand, setSavingBrand] = useState(false);
  const [savedBrand, setSavedBrand]   = useState(false);
  const [testing, setTesting]   = useState(false);
  const [saved, setSaved]       = useState(false);
  const [error, setError]       = useState('');
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [showPass, setShowPass] = useState(false);

  useEffect(() => {
    Promise.all([settingsApi.getSmtp(), settingsApi.getBranding()]).then(([smtp, branding]) => {
      setForm(smtp);
      setBrand(branding);
      setLoading(false);
    });
  }, []);

  const handleSaveBrand = async () => {
    setSavingBrand(true); setSavedBrand(false);
    try {
      await settingsApi.saveBranding(brand);
      setSavedBrand(true);
      setTimeout(() => setSavedBrand(false), 3000);
    } finally {
      setSavingBrand(false);
    }
  };

  const set = (key: keyof SmtpSettings, value: string) =>
    setForm(prev => ({ ...prev, [key]: value }));

  const applyPreset = (preset: typeof PRESETS[0]) => {
    setForm(prev => ({
      ...prev,
      smtpHost:   preset.host,
      smtpPort:   preset.port,
      smtpSecure: preset.secure,
    }));
  };

  const handleSave = async () => {
    setError(''); setSaving(true); setSaved(false);
    try {
      await settingsApi.saveSmtp(form);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setError(''); setTestResult(null); setTesting(true);
    try {
      const res = await settingsApi.testSmtp({ ...form, testEmail });
      setTestResult({ ok: true, msg: res.message });
    } catch (e: any) {
      setTestResult({ ok: false, msg: e?.response?.data?.error || e.message || 'Test failed' });
    } finally {
      setTesting(false);
    }
  };

  if (loading) return <div className="flex justify-center py-20"><Spinner size="lg" /></div>;

  const configured = !!(form.smtpHost && form.smtpUser && form.smtpPass);

  return (
    <div className="max-w-2xl mx-auto px-4 py-8">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-2 text-sm text-gray-500 mb-6">
        <Link to="/" className="hover:text-gray-700">Dashboard</Link>
        <span>/</span>
        <span className="text-gray-900">Settings</span>
      </nav>

      <h1 className="text-xl font-bold text-gray-900 mb-1">Settings</h1>
      <p className="text-sm text-gray-500 mb-6">Configure email delivery for signing invitations.</p>

      {/* Status banner */}
      <div className={`flex items-center gap-3 p-4 rounded-xl mb-6 text-sm font-medium ${
        configured
          ? 'bg-green-50 border border-green-200 text-green-700'
          : 'bg-yellow-50 border border-yellow-200 text-yellow-700'
      }`}>
        <span className="text-lg">{configured ? '✅' : '⚠️'}</span>
        {configured
          ? `SMTP configured — emails will be sent via ${form.smtpHost}`
          : 'No SMTP configured — signing invitations use a test service and won\'t reach real inboxes'}
      </div>

      {/* Branding Card */}
      <div className="card p-6 space-y-4 mb-4">
        <div>
          <h2 className="font-semibold text-gray-900">Branding</h2>
          <p className="text-sm text-gray-500 mt-0.5">Customize the app name shown on the dashboard.</p>
        </div>
        <div>
          <label className="label">App Name</label>
          <input
            className="input"
            placeholder="E-Signature Platform"
            value={brand.brandName}
            onChange={e => setBrand(prev => ({ ...prev, brandName: e.target.value }))}
          />
        </div>
        <div>
          <label className="label">Tagline</label>
          <input
            className="input"
            placeholder="Manage and track your signature workflows"
            value={brand.brandTagline}
            onChange={e => setBrand(prev => ({ ...prev, brandTagline: e.target.value }))}
          />
        </div>
        <button onClick={handleSaveBrand} disabled={savingBrand} className="btn-primary w-full">
          {savingBrand ? 'Saving…' : savedBrand ? '✅ Saved!' : '💾 Save Branding'}
        </button>
      </div>

      {/* SMTP Card */}
      <div className="card p-6 space-y-5">
        <h2 className="font-semibold text-gray-900">SMTP Email Settings</h2>

        {/* Quick presets */}
        <div>
          <p className="label mb-2">Quick Setup</p>
          <div className="flex gap-2 flex-wrap">
            {PRESETS.map(p => (
              <button
                key={p.label}
                onClick={() => applyPreset(p)}
                className="px-3 py-1.5 text-sm rounded-lg border border-gray-300 hover:border-blue-400 hover:text-blue-600 transition-colors"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          {/* Host */}
          <div className="col-span-2 sm:col-span-1">
            <label className="label">SMTP Host *</label>
            <input
              className="input"
              placeholder="smtp.gmail.com"
              value={form.smtpHost}
              onChange={e => set('smtpHost', e.target.value)}
            />
          </div>

          {/* Port */}
          <div>
            <label className="label">Port</label>
            <input
              className="input"
              placeholder="587"
              value={form.smtpPort}
              onChange={e => set('smtpPort', e.target.value)}
            />
          </div>

          {/* User */}
          <div className="col-span-2">
            <label className="label">Username / Email *</label>
            <input
              className="input"
              type="email"
              placeholder="you@gmail.com"
              value={form.smtpUser}
              onChange={e => set('smtpUser', e.target.value)}
            />
          </div>

          {/* Password */}
          <div className="col-span-2">
            <label className="label">Password / App Password *</label>
            <div className="relative">
              <input
                className="input pr-10"
                type={showPass ? 'text' : 'password'}
                placeholder="Your email password or app password"
                value={form.smtpPass}
                onChange={e => set('smtpPass', e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowPass(v => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 text-sm"
              >
                {showPass ? 'Hide' : 'Show'}
              </button>
            </div>
            <p className="text-xs text-gray-400 mt-1">
              For Gmail, use an <strong>App Password</strong> (Google Account → Security → App Passwords).
            </p>
          </div>

          {/* From */}
          <div className="col-span-2">
            <label className="label">From Address</label>
            <input
              className="input"
              type="email"
              placeholder="E-Signature &lt;you@gmail.com&gt; (defaults to username)"
              value={form.smtpFrom}
              onChange={e => set('smtpFrom', e.target.value)}
            />
          </div>

          {/* Secure */}
          <div className="col-span-2">
            <label className="label">Encryption</label>
            <div className="flex gap-3">
              {[
                { v: 'false', label: 'STARTTLS (port 587)', hint: 'Recommended' },
                { v: 'true',  label: 'SSL/TLS (port 465)',  hint: '' },
              ].map(opt => (
                <button
                  key={opt.v}
                  type="button"
                  onClick={() => set('smtpSecure', opt.v)}
                  className={`flex-1 py-2 px-3 rounded-lg border-2 text-sm font-medium text-left transition-all ${
                    form.smtpSecure === opt.v
                      ? 'border-blue-500 bg-blue-50 text-blue-700'
                      : 'border-gray-200 text-gray-600 hover:border-gray-300'
                  }`}
                >
                  {opt.label}
                  {opt.hint && <span className="ml-1 text-xs text-green-600">({opt.hint})</span>}
                </button>
              ))}
            </div>
          </div>
        </div>

        {error && <p className="text-red-600 text-sm">{error}</p>}

        <button
          onClick={handleSave}
          disabled={saving}
          className="btn-primary w-full"
        >
          {saving ? 'Saving…' : saved ? '✅ Saved!' : '💾 Save Settings'}
        </button>
      </div>

      {/* Test Card */}
      <div className="card p-6 space-y-4 mt-4">
        <h2 className="font-semibold text-gray-900">Send Test Email</h2>
        <p className="text-sm text-gray-500">
          Verify your SMTP settings by sending a test email. Save your settings first.
        </p>
        <div>
          <label className="label">Send test to</label>
          <input
            className="input"
            type="email"
            placeholder="recipient@example.com"
            value={testEmail}
            onChange={e => setTestEmail(e.target.value)}
          />
        </div>

        {testResult && (
          <div className={`p-3 rounded-lg text-sm ${
            testResult.ok
              ? 'bg-green-50 border border-green-200 text-green-700'
              : 'bg-red-50 border border-red-200 text-red-700'
          }`}>
            {testResult.ok ? '✅ ' : '❌ '}{testResult.msg}
          </div>
        )}

        <button
          onClick={handleTest}
          disabled={testing || !configured}
          className="btn-secondary w-full disabled:opacity-50"
        >
          {testing ? 'Sending…' : '📧 Send Test Email'}
        </button>
        {!configured && (
          <p className="text-xs text-gray-400 text-center">Fill in and save SMTP settings above first.</p>
        )}
      </div>
    </div>
  );
}
