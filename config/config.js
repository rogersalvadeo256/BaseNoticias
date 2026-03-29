require('dotenv').config();

const toBool = (value, fallback = false) => {
  if (value === undefined) return fallback;
  return ['true', '1', 'yes', 'y'].includes(String(value).toLowerCase());
};

const baseConfig = {
  username: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 1433),
  dialect: process.env.DB_DIALECT || 'mssql',
  logging: toBool(process.env.DB_LOGGING, false) ? console.log : false,
  dialectOptions: {
    options: {
      encrypt: toBool(process.env.DB_SSL, false),
      trustServerCertificate: toBool(process.env.DB_TRUST_SERVER_CERTIFICATE, true)
    }
  }
};

module.exports = {
  development: baseConfig,
  test: baseConfig,
  production: baseConfig
};
