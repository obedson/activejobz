import dotenv from 'dotenv';

dotenv.config();

function read(key: string, fallback?: string): string {
  const value = process.env[key];
  if (value === undefined || value === '') {
    if (fallback !== undefined) return fallback;
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

function readInt(key: string, fallback: number): number {
  const raw = process.env[key];
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isNaN(parsed) ? fallback : parsed;
}

export const env = {
  port: readInt('PORT', 5000),
  nodeEnv: read('NODE_ENV', 'development'),
  isProduction: read('NODE_ENV', 'development') === 'production',
  clientUrl: read('CLIENT_URL', 'http://localhost:5173'),

  db: {
    host: read('DB_HOST', 'localhost'),
    port: readInt('DB_PORT', 3306),
    user: read('DB_USER', 'root'),
    password: read('DB_PASSWORD', ''),
    database: read('DB_NAME', 'activejobz'),
    connectionLimit: readInt('DB_CONNECTION_LIMIT', 10),
  },

  jwt: {
    secret: read('JWT_SECRET', 'dev-secret-change-me'),
    expiresIn: read('JWT_EXPIRES_IN', '7d'),
  },

  bcryptRounds: readInt('BCRYPT_ROUNDS', 12),

  upload: {
    dir: read('UPLOAD_DIR', 'uploads'),
    maxMb: readInt('MAX_UPLOAD_MB', 10),
  },

  s3: {
    endpoint: read('S3_ENDPOINT', ''),
    region: read('S3_REGION', ''),
    bucket: read('S3_BUCKET', ''),
    accessKeyId: read('S3_ACCESS_KEY_ID', ''),
    secretAccessKey: read('S3_SECRET_ACCESS_KEY', ''),
  },

  llm: {
    provider: read('LLM_PROVIDER', 'longcat') as 'longcat' | 'gemini' | 'openai',
    baseUrl: read('LLM_BASE_URL', ''),
    apiKey: read('LLM_API_KEY', ''),
    model: read('LLM_MODEL', ''),
    geminiApiKey: read('GEMINI_API_KEY', ''),
    openaiApiKey: read('OPENAI_API_KEY', ''),
  },
};

export type AppEnv = typeof env;