const { DataTypes } = require('sequelize');
const sequelize = require('../database/sequelize');

const DailySummary = sequelize.define(
  'DailySummary',
  {
    id: {
      type: DataTypes.BIGINT,
      autoIncrement: true,
      primaryKey: true
    },
    summaryDate: {
      type: DataTypes.DATEONLY,
      allowNull: false,
      unique: true
    },
    newsCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0
    },
    summary: {
      type: DataTypes.TEXT,
      allowNull: false
    },
    modelName: {
      type: DataTypes.STRING(100),
      allowNull: false
    },
    enviado: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    }
  },
  {
    tableName: 'daily_summaries',
    timestamps: true
  }
);

module.exports = DailySummary;
