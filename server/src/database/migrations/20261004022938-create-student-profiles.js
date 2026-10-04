"use strict";

/** @type {import("sequelize-cli").Migration} */
module.exports = {
  async up(queryInterface) {
    const sql = `
      CREATE TABLE student_profiles (
        id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
        display_name text NOT NULL,
        target_role text,
        target_level text NOT NULL DEFAULT 'both'
          CHECK (target_level IN ('internship', 'entry_level', 'both')),
        open_to_remote boolean NOT NULL DEFAULT false,
        onboarding_completed_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      ALTER TABLE student_profiles ENABLE ROW LEVEL SECURITY;
      REVOKE ALL ON student_profiles FROM anon, authenticated;
    `;
    await queryInterface.sequelize.transaction((transaction) =>
      queryInterface.sequelize.query(sql, { transaction })
    );
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction((transaction) =>
      queryInterface.dropTable("student_profiles", { transaction })
    );
  },
};
