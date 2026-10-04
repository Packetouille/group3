import { sequelize } from "../../src/database";

afterAll(() => sequelize.close());

it("connects to TEST_DATABASE_URL", async () => {
  await expect(sequelize.authenticate()).resolves.toBeUndefined();
  expect(sequelize.config.username).toBe(new URL(process.env.TEST_DATABASE_URL!).username);
});
