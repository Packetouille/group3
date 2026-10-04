"use strict";

/** @type {import("sequelize-cli").Migration} */
module.exports = {
  async up(queryInterface) {
    const sql = `
      CREATE TABLE suggestions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        note_id uuid NOT NULL REFERENCES notes (id) ON DELETE CASCADE,
        title text NOT NULL,
        operation text NOT NULL
          CHECK (operation IN ('set_field', 'add_item', 'append_bullet', 'replace_bullet')),
        target jsonb NOT NULL,
        before_value jsonb,
        proposed_value jsonb NOT NULL,
        rationale text NOT NULL,
        evidence jsonb NOT NULL,
        status text NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'accepted', 'edited', 'dismissed')),
        approved_value jsonb,
        base_resume_version integer NOT NULL CHECK (base_resume_version > 0),
        applied_resume_version integer CHECK (applied_resume_version > 0),
        reviewed_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT suggestions_review_fields_check CHECK (
          CASE status
            WHEN 'pending' THEN
              approved_value IS NULL AND applied_resume_version IS NULL AND reviewed_at IS NULL
            WHEN 'dismissed' THEN
              approved_value IS NULL AND applied_resume_version IS NULL AND reviewed_at IS NOT NULL
            ELSE
              approved_value IS NOT NULL AND applied_resume_version IS NOT NULL AND reviewed_at IS NOT NULL
          END
        )
      );
      CREATE INDEX suggestions_note_id_status_idx ON suggestions (note_id, status);
      ALTER TABLE suggestions ENABLE ROW LEVEL SECURITY;
      REVOKE ALL ON suggestions FROM anon, authenticated;
    `;
    await queryInterface.sequelize.transaction((transaction) =>
      queryInterface.sequelize.query(sql, { transaction })
    );
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction((transaction) =>
      queryInterface.dropTable("suggestions", { transaction })
    );
  },
};
