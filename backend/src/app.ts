import cors from 'cors';
import express from 'express';
import { setupExpressRequestContext } from 'posthog-node';
import { posthog } from './config/posthog.js';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { securityHeaders } from './middleware/security.js';
import aiRoutes from './modules/ai/ai.routes.js';
import applicationRoutes from './modules/applications/applications.routes.js';
import authRoutes from './modules/auth/auth.routes.js';
import billingRoutes from './modules/billing/billing.routes.js';
import credentialsRoutes from './modules/credentials/credentials.routes.js';
import documentRoutes from './modules/documents/documents.routes.js';
import employerRoutes from './modules/employer/employer.routes.js';
import externalJobsRoutes from './modules/external-jobs/external-jobs.routes.js';
import syncRoutes from './modules/external-jobs/sync.routes.js';
import trackersRoutes from './modules/external-jobs/trackers.routes.js';
import interestsRoutes from './modules/interests/interests.routes.js';
import jobRoutes from './modules/jobs/jobs.routes.js';
import profileRoutes from './modules/profile/profile.routes.js';

export function createApp() {
  const app = express();

  app.use(securityHeaders);
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || env.clientOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
    }),
  );

  // Paystack webhook needs the raw Buffer for HMAC-SHA512 signature verification.
  app.use('/api/billing/paystack/webhook', express.raw({ type: 'application/json', limit: '1mb' }));
  // Opens a PostHog context per request (picks up X-POSTHOG-DISTINCT-ID / SESSION-ID
  // headers); authenticate() then binds the verified user id inside it.
  if (posthog) setupExpressRequestContext(posthog, app);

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
  app.use('/api/credentials', credentialsRoutes);
  app.use('/api/interests', interestsRoutes);
  app.use('/api/billing', billingRoutes);
  app.use('/api/trackers', trackersRoutes);
  app.use('/api/external-jobs', externalJobsRoutes);
  app.use('/api/sync', syncRoutes);
  app.use('/api', jobRoutes);
  app.use('/api', applicationRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
