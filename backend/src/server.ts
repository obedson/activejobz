import { createApp } from './app.js';
import { checkConnection, closePool } from './config/db.js';
import { env } from './config/env.js';
import { posthogLogger, shutdownPostHog } from './config/posthog.js';
import { applyMigrations } from './db/migrate.js';

async function main(): Promise<void> {
  try {
    await checkConnection();
    console.log('[db] MySQL connection established');
    await applyMigrations();
    console.log('[db] Additive migrations verified');
  } catch (error) {
    console.error('[db] Startup database error. Check DB_* environment variables.');
    console.error(error);
    process.exit(1);
  }

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`[api] listening on http://localhost:${env.port}`);
    posthogLogger?.info('api started', { port: env.port, node_env: env.nodeEnv });
  });

  const shutdown = (signal: string) => {
    console.log(`[api] ${signal} received, shutting down`);
    server.close(() => {
      void Promise.all([closePool(), shutdownPostHog()]).finally(() => process.exit(0));
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

void main();
