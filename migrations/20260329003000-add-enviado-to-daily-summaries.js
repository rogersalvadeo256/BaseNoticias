'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('daily_summaries', 'enviado', {
      type: Sequelize.BOOLEAN,
      allowNull: false,
      defaultValue: false
    });

    await queryInterface.addIndex('daily_summaries', ['enviado']);
  },

  async down(queryInterface) {
    await queryInterface.removeIndex('daily_summaries', ['enviado']);
    await queryInterface.removeColumn('daily_summaries', 'enviado');
  }
};
