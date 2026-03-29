const { DataTypes } = require('sequelize');
const sequelize = require('../database/sequelize');

const TelegramUser = sequelize.define(
  'TelegramUser',
  {
    id: {
      type: DataTypes.BIGINT,
      autoIncrement: true,
      primaryKey: true
    },
    telegramId: {
      type: DataTypes.BIGINT,
      allowNull: false,
      unique: true
    },
    nome: {
      type: DataTypes.STRING(255),
      allowNull: true
    },
    ativo: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true
    }
  },
  {
    tableName: 'telegram_users',
    timestamps: true
  }
);

module.exports = TelegramUser;
