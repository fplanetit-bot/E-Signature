import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import path from 'path';

import { initDatabase } from './config/database';
import { errorHandler } from './middleware/errorHandler';

import documentRoutes from './routes/documents';
import signerRoutes from './routes/signers';
import fieldRoutes from './routes/fields';
import signRoutes from './routes/sign';
import aiRoutes from './routes/ai';
import workflowRoutes from './routes/workflow';
import settingsRoutes from './routes/settings';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173', credentials: true }));
app.use(morgan('dev'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

app.use('/api/documents', documentRoutes);
app.use('/api/documents/:id/signers', signerRoutes);
app.use('/api/documents/:id/fields', fieldRoutes);
app.use('/api/sign', signRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/workflow', workflowRoutes);
app.use('/api/settings', settingsRoutes);

app.get('/api/health', (_req, res) => res.json({ status: 'ok', timestamp: new Date().toISOString() }));

app.use(errorHandler);

// Initialize DB (async WASM load) then start server
initDatabase().then(() => {
  app.listen(PORT, () => {
    console.log(`🚀 E-Signature API running on http://localhost:${PORT}`);
    if (!process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY === 'your_anthropic_api_key_here') {
      console.warn('⚠️  ANTHROPIC_API_KEY not set — AI features will not work');
    }
  });
}).catch((err) => {
  console.error('Failed to initialize database:', err);
  process.exit(1);
});

export default app;
