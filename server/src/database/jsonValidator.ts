import { z } from "zod";

export const assertMatches = (schema: z.ZodType, value: unknown) => {
  const result = schema.safeParse(value);
  if (!result.success) throw new Error(z.prettifyError(result.error));
};

// Sequelize attribute validator that checks a JSON column against a Zod schema before saving.
export const jsonValidator = (schema: z.ZodType) => ({
  matchesSchema(value: unknown) {
    if (value == null) return; // NOT NULL is enforced by allowNull and the database
    assertMatches(schema, value);
  },
});
