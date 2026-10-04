"use strict";

/** @type {import("sequelize-cli").Migration} */
module.exports = {
  async up(queryInterface) {
    const sql = `
      CREATE TABLE notes (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        resume_id uuid NOT NULL REFERENCES resumes (id) ON DELETE CASCADE,
        parent_note_id uuid UNIQUE REFERENCES notes (id) ON DELETE CASCADE,
        category text NOT NULL CHECK (category IN ('course', 'project', 'work', 'other')),
        body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 10000),
        follow_up_question text,
        follow_up_skipped_at timestamptz,
        generated_at timestamptz,
        model text,
        prompt_version text,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT notes_follow_up_skipped_at_check
          CHECK (follow_up_skipped_at IS NULL OR follow_up_question IS NOT NULL),
        CONSTRAINT notes_generation_fields_check
          CHECK ((generated_at IS NULL) = (model IS NULL) AND (model IS NULL) = (prompt_version IS NULL))
      );
      CREATE INDEX notes_resume_id_created_at_idx ON notes (resume_id, created_at);
      ALTER TABLE notes ENABLE ROW LEVEL SECURITY;
      REVOKE ALL ON notes FROM anon, authenticated;
    `;
    await queryInterface.sequelize.transaction((transaction) =>
      queryInterface.sequelize.query(sql, { transaction })
    );
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction((transaction) =>
      queryInterface.dropTable("notes", { transaction })
    );
  },
};
