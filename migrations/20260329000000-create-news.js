'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.createTable('news', {
      id: {
        allowNull: false,
        autoIncrement: true,
        primaryKey: true,
        type: Sequelize.BIGINT
      },
      guid: {
        type: Sequelize.STRING(1024),
        allowNull: false,
        unique: true
      },
      title: {
        type: Sequelize.STRING(500),
        allowNull: false
      },
      subtitle: {
        type: Sequelize.TEXT,
        allowNull: true
      },
      link: {
        type: Sequelize.STRING(2048),
        allowNull: false,
        unique: true
      },
      description: {
        type: Sequelize.TEXT,
        allowNull: true
      },
      imageUrl: {
        type: Sequelize.STRING(2048),
        allowNull: true
      },
      category: {
        type: Sequelize.STRING(255),
        allowNull: true
      },
      source: {
        type: Sequelize.STRING(100),
        allowNull: false,
        defaultValue: 'g1'
      },
      publishedAt: {
        type: Sequelize.DATE,
        allowNull: true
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

    await queryInterface.addIndex('news', ['publishedAt']);
    await queryInterface.addIndex('news', ['source']);
  },

  async down(queryInterface) {
    await queryInterface.dropTable('news');
  }
};
