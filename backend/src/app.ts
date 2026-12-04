import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import aiRoutes from './modules/ai/ai.routes.js';
import applicationRoutes from './modules/applications/applications.routes.js';
import authRoutes from './modules/auth/auth.routes.js';
import documentRoutes from './modules/documents/documents.routes.js';
import employerRoutes from './modules/employer/employer.routes.js';
import jobRoutes from './modules/jobs/jobs.routes.js';
import profileRoutes from './modules/profile/profile.routes.js';

export function createApp() {
  const app = express();

  app.use(cors({ origin: env.clientUrl, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  // Role-scoped routers are mounted on their own prefixes so their guards never
  // shadow unrelated routes; the public job router stays last-but-one.
  app.use('/api/auth', authRoutes);
  app.use('/api/employer', employerRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api/profile', profileRoutes);
  app.use('/api/documents', documentRoutes);
  app.use('/api', jobRoutes);
  app.use('/api', applicationRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}