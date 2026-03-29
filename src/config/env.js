const dotenv = require('dotenv');

dotenv.config();

const toBool = (value, fallback = false) => {
  if (value === undefined) return fallback;
  return ['true', '1', 'yes', 'y'].includes(String(value).toLowerCase());
};

const requiredVars = ['DB_HOST', 'DB_NAME', 'DB_USER', 'DB_PASSWORD'];

for (const variable of requiredVars) {
  if (!process.env[variable]) {
    throw new Error(`Missing required environment variable: ${variable}`);
  }
}

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 3000),
  rssUrl: process.env.RSS_URL || 'https://g1.globo.com/rss/g1/sp/bauru-marilia/',
  syncIntervalMinutes: Number(process.env.SYNC_INTERVAL_MINUTES || 15),
  dataInicial: process.env.DATA_INICIAL || '2026-03-01',
  newsTimezoneOffset: process.env.NEWS_TIMEZONE_OFFSET || '-03:00',
  ollama: {
    baseUrl: process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434',
    initialSummaryModel: process.env.OLLAMA_INITIAL_SUMMARY_MODEL || 'llama1b',
    dailySummaryModel: process.env.OLLAMA_DAILY_SUMMARY_MODEL || 'llama3b',
    timeoutMs: Number(process.env.OLLAMA_TIMEOUT_MS || 120000)
  },
  db: {
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 1433),
    name: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    dialect: process.env.DB_DIALECT || 'mssql',
    logging: toBool(process.env.DB_LOGGING, false),
    ssl: toBool(process.env.DB_SSL, false),
    trustServerCertificate: toBool(process.env.DB_TRUST_SERVER_CERTIFICATE, true)
  }
};
