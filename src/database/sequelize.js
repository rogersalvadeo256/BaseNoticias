const { Sequelize } = require('sequelize');
const env = require('../config/env');

const sequelize = new Sequelize(env.db.name, env.db.user, env.db.password, {
  host: env.db.host,
  port: env.db.port,
  dialect: env.db.dialect,
  logging: env.db.logging ? console.log : false,
  dialectOptions: {
    options: {
      encrypt: env.db.ssl,
      trustServerCertificate: env.db.trustServerCertificate
    }
  }
});

module.exports = sequelize;
