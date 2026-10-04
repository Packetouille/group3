import { QueryTypes } from "sequelize";
import { sequelize } from "../../src/database";
import { Resume, StudentProfile } from "../../src/database/models";
import { emptyResumeDocument } from "../../src/schemas/resume";

export const findJohnId = async () => {
  const [john] = await sequelize.query<{ id: string }>(
    "SELECT id FROM auth.users WHERE email = 'john.doe@example.com'",
    { type: QueryTypes.SELECT }
  );
  if (!john) throw new Error("Create john.doe@example.com in the test project's Authentication dashboard.");
  return john.id;
};

export const createStudent = (id: string) =>
  sequelize.transaction(async (transaction) => {
    await StudentProfile.create({ id, displayName: "John Doe" }, { transaction });
    return Resume.create({ studentId: id, document: emptyResumeDocument() }, { transaction });
  });
