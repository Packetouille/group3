"use strict";

/** @type {import("sequelize-cli").Migration} */
module.exports = {
  async up(queryInterface) {
    const sql = `
      CREATE TABLE resume_analyses (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        job_match_id uuid NOT NULL REFERENCES job_matches (id) ON DELETE CASCADE,
        resume_version integer NOT NULL CHECK (resume_version > 0),
        resume_saved_at timestamptz NOT NULL,
        resume_snapshot jsonb NOT NULL,
        result jsonb NOT NULL,
        model text NOT NULL,
        prompt_version text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX resume_analyses_job_match_id_created_at_idx ON resume_analyses (job_match_id, created_at);
      ALTER TABLE resume_analyses ENABLE ROW LEVEL SECURITY;
      REVOKE ALL ON resume_analyses FROM anon, authenticated;
    `;
    await queryInterface.sequelize.transaction((transaction) =>
      queryInterface.sequelize.query(sql, { transaction })
    );
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction((transaction) =>
      queryInterface.dropTable("resume_analyses", { transaction })
    );
  },
};
