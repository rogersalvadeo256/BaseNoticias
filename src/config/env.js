const dotenv = require('dotenv');
const dayjs = require('dayjs');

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

const initialYear = Number(process.env.ANO_INICIAL || 2026);
const initialMonth = Number(process.env.MES_INICIAL || 3);
const initialDay = Number(process.env.DIA_INICIAL || 28);

if (!Number.isInteger(initialYear) || !Number.isInteger(initialMonth) || !Number.isInteger(initialDay)) {
  throw new Error('Invalid initial date. ANO_INICIAL, MES_INICIAL and DIA_INICIAL must be integers');
}

if (initialMonth < 1 || initialMonth > 12 || initialDay < 1 || initialDay > 31) {
  throw new Error('Invalid initial date. Check ANO_INICIAL, MES_INICIAL and DIA_INICIAL');
}

const computedInitialDate = dayjs()
  .year(initialYear)
  .month(initialMonth - 1)
  .date(initialDay)
  .startOf('day');

if (
  !computedInitialDate.isValid() ||
  computedInitialDate.year() !== initialYear ||
  computedInitialDate.month() !== initialMonth - 1 ||
  computedInitialDate.date() !== initialDay
) {
  throw new Error('Invalid initial date. Check ANO_INICIAL, MES_INICIAL and DIA_INICIAL');
}

module.exports = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 3000),
  rssUrl: process.env.RSS_URL || 'https://g1.globo.com/rss/g1/sp/bauru-marilia/',
  syncIntervalMinutes: Number(process.env.SYNC_INTERVAL_MINUTES || 15),
  dataInicial: computedInitialDate.format('YYYY-MM-DD'),
  ollama: {
    baseUrl: process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434',
    initialSummaryModel: process.env.OLLAMA_INITIAL_SUMMARY_MODEL || 'llama1b',
    dailySummaryModel: process.env.OLLAMA_DAILY_SUMMARY_MODEL || 'llama3b'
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
  },
  telegram: {
    botToken: process.env.TELEGRAM_BOT_TOKEN || '',
    adminId: process.env.TELEGRAM_ADMIN_ID || ''
  }
};
