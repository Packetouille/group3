"use strict";

/** @type {import("sequelize-cli").Migration} */
module.exports = {
  async up(queryInterface) {
    const sql = `
      ALTER TABLE "SequelizeMeta" ENABLE ROW LEVEL SECURITY;
      REVOKE ALL ON "SequelizeMeta" FROM anon, authenticated;
    `;
    await queryInterface.sequelize.transaction((transaction) =>
      queryInterface.sequelize.query(sql, { transaction })
    );
  },

  // Nothing to undo: the migration log stays protected.
  async down() {},
};
