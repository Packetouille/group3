import { QueryTypes } from "sequelize";
import { sequelize } from "../../src/database";

afterAll(() => sequelize.close());

it("enables RLS and blocks browser roles on every public table", async () => {
  const privileges = "SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER";
  const tables = await sequelize.query<{ relname: string; rls: boolean; browser: boolean }>(
    `SELECT relname, relrowsecurity AS rls,
       has_table_privilege('anon', oid, :privileges)
         OR has_table_privilege('authenticated', oid, :privileges) AS browser
     FROM pg_class
     WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p')`,
    { type: QueryTypes.SELECT, replacements: { privileges } }
  );
  expect(tables.length).toBeGreaterThan(0);
  expect(tables.filter((table) => !table.rls || table.browser)).toEqual([]);
});
