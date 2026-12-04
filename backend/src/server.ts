import { createApp } from './app.js';
import { closePool, checkConnection } from './config/db.js';
import { env } from './config/env.js';

async function main(): Promise<void> {
  try {
    await checkConnection();
    console.log('[db] MySQL connection established');
  } catch (error) {
    console.error('[db] Could not connect to MySQL. Check DB_* environment variables.');
    console.error(error);
    process.exit(1);
  }

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`[api] listening on http://localhost:${env.port}`);
  });

  const shutdown = (signal: string) => {
    console.log(`[api] ${signal} received, shutting down`);
    server.close(() => {
      void closePool().finally(() => process.exit(0));
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

void main();