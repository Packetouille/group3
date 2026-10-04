"use strict";

/** @type {import("sequelize-cli").Migration} */
module.exports = {
  async up(queryInterface) {
    const sql = `
      CREATE TABLE resumes (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        student_id uuid NOT NULL UNIQUE REFERENCES student_profiles (id) ON DELETE CASCADE,
        document jsonb NOT NULL,
        version integer NOT NULL DEFAULT 1 CHECK (version > 0),
        saved_at timestamptz NOT NULL DEFAULT now(),
        last_job_search jsonb,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      ALTER TABLE resumes ENABLE ROW LEVEL SECURITY;
      REVOKE ALL ON resumes FROM anon, authenticated;
    `;
    await queryInterface.sequelize.transaction((transaction) =>
      queryInterface.sequelize.query(sql, { transaction })
    );
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction((transaction) =>
      queryInterface.dropTable("resumes", { transaction })
    );
  },
};
