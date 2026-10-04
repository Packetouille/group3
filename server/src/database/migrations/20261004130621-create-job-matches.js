"use strict";

/** @type {import("sequelize-cli").Migration} */
module.exports = {
  async up(queryInterface) {
    const sql = `
      CREATE TABLE job_matches (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        resume_id uuid NOT NULL REFERENCES resumes (id) ON DELETE CASCADE,
        batch_id uuid NOT NULL,
        position integer NOT NULL CHECK (position > 0),
        source text NOT NULL CHECK (source IN ('greenhouse', 'lever', 'ashby', 'demo')),
        title text NOT NULL,
        company text NOT NULL,
        location text,
        workplace text NOT NULL DEFAULT 'unknown'
          CHECK (workplace IN ('remote', 'hybrid', 'onsite', 'unknown')),
        role_level text NOT NULL DEFAULT 'unknown'
          CHECK (role_level IN ('internship', 'entry_level', 'other', 'unknown')),
        source_url text NOT NULL CHECK (source_url ~* '^https?://'),
        description_text text NOT NULL,
        published_at timestamptz,
        searched_at timestamptz NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (resume_id, batch_id, position)
      );
      ALTER TABLE job_matches ENABLE ROW LEVEL SECURITY;
      REVOKE ALL ON job_matches FROM anon, authenticated;
    `;
    await queryInterface.sequelize.transaction((transaction) =>
      queryInterface.sequelize.query(sql, { transaction })
    );
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction((transaction) =>
      queryInterface.dropTable("job_matches", { transaction })
    );
  },
};
