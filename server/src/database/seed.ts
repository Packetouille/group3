// npm run db:seed: loads the demo students into the database in DATABASE_URL. Run once.
import { UniqueConstraintError } from "sequelize";
import { sequelize } from ".";
import { seedDemo } from "./demoSeed";

seedDemo()
  .then(() => console.log("Seeded John Doe and Jane Doe."))
  .catch((error: unknown) => {
    if (error instanceof UniqueConstraintError) console.error("Already seeded: the demo students exist. Nothing changed.");
    else console.error(error);
    process.exitCode = 1;
  })
  .finally(() => sequelize.close());
