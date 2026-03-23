import axios from 'axios';

const api = axios.create({ baseURL: '/api/settings' });

export type SmtpSettings = {
  smtpHost: string;
  smtpPort: string;
  smtpUser: string;
  smtpPass: string;
  smtpFrom: string;
  smtpSecure: string;
};

export type BrandingSettings = {
  brandName: string;
  brandTagline: string;
};

export const settingsApi = {
  getSmtp: async (): Promise<SmtpSettings> => {
    const { data } = await api.get('/smtp');
    return data;
  },

  saveSmtp: async (settings: SmtpSettings): Promise<void> => {
    await api.put('/smtp', settings);
  },

  testSmtp: async (settings: SmtpSettings & { testEmail: string }): Promise<{ message: string }> => {
    const { data } = await api.post('/smtp/test', settings);
    return data;
  },

  getBranding: async (): Promise<BrandingSettings> => {
    const { data } = await api.get('/branding');
    return data;
  },

  saveBranding: async (settings: BrandingSettings): Promise<void> => {
    await api.put('/branding', settings);
  },
};
