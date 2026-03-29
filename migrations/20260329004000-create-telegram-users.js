'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('telegram_users', {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.BIGINT
      },
      telegramId: {
        type: Sequelize.BIGINT,
        allowNull: false,
        unique: true
      },
      nome: {
        type: Sequelize.STRING(255),
        allowNull: true
      },
      ativo: {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: true
      },
      createdAt: {
        allowNull: false,
        type: Sequelize.DATE,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      },
      updatedAt: {
        allowNull: false,
        type: Sequelize.DATE,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      }
    });

    await queryInterface.addIndex('telegram_users', ['telegramId']);
    await queryInterface.addIndex('telegram_users', ['ativo']);
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('telegram_users', ['telegramId']);
    await queryInterface.removeIndex('telegram_users', ['ativo']);
    await queryInterface.dropTable('telegram_users');
  }
};
