import { randomUUID } from "node:crypto";
import { ForeignKeyConstraintError, QueryTypes, UniqueConstraintError } from "sequelize";
import { sequelize } from "../../src/database";
import { Resume, StudentProfile } from "../../src/database/models";
import { emptyResumeDocument } from "../../src/schemas/resume";

let johnId: string;

const createJohn = () =>
  sequelize.transaction(async (transaction) => {
    await StudentProfile.create({ id: johnId, displayName: "John Doe" }, { transaction });
    await Resume.create({ studentId: johnId, document: emptyResumeDocument() }, { transaction });
  });

beforeAll(async () => {
  const [john] = await sequelize.query<{ id: string }>(
    "SELECT id FROM auth.users WHERE email = 'john.doe@example.com'",
    { type: QueryTypes.SELECT }
  );
  if (!john) throw new Error("Create john.doe@example.com in the test project's Authentication dashboard.");
  johnId = john.id;
});

beforeEach(() => StudentProfile.destroy({ where: { id: johnId } }));

afterAll(async () => {
  await StudentProfile.destroy({ where: { id: johnId } });
  await sequelize.close();
});

it("creates a profile with an empty resume", async () => {
  await createJohn();
  const profile = await StudentProfile.findByPk(johnId, { include: Resume });
  const resume = profile?.get("Resume") as InstanceType<typeof Resume> | undefined;

  expect(profile).toMatchObject({ displayName: "John Doe", targetLevel: "both", openToRemote: false });
  expect(resume).toMatchObject({ version: 1, document: emptyResumeDocument(), lastJobSearch: null });
  expect(resume?.savedAt).toBeInstanceOf(Date);
});

it("rejects a malformed resume document", async () => {
  await StudentProfile.create({ id: johnId, displayName: "John Doe" });
  const document = { ...emptyResumeDocument(), skills: [{ name: "SQL" }] } as never;
  await expect(Resume.create({ studentId: johnId, document })).rejects.toThrow(/skills\[0\]\.id/);
});

it("validates JSON on bulkCreate and update too", async () => {
  await createJohn();
  const document = { ...emptyResumeDocument(), skills: [{ name: "SQL" }] } as never;
  await expect(Resume.bulkCreate([{ studentId: johnId, document }])).rejects.toMatchObject({
    errors: [expect.objectContaining({ message: expect.stringMatching(/skills\[0\]\.id/) })],
  });

  const resume = await Resume.findOne({ where: { studentId: johnId }, rejectOnEmpty: true });
  await expect(resume.update({ lastJobSearch: { resultCount: -1 } as never })).rejects.toThrow(/resultCount/);
});

it("allows only one resume per student", async () => {
  await createJohn();
  await expect(Resume.create({ studentId: johnId, document: emptyResumeDocument() })).rejects.toBeInstanceOf(
    UniqueConstraintError
  );
});

it("rejects an unknown target level", async () => {
  const profile = { id: johnId, displayName: "John Doe", targetLevel: "senior" as never };
  await expect(StudentProfile.create(profile)).rejects.toThrow(/student_profiles_target_level_check/);
});

it("requires a Supabase Auth user", async () => {
  await expect(StudentProfile.create({ id: randomUUID(), displayName: "Nobody" })).rejects.toBeInstanceOf(
    ForeignKeyConstraintError
  );
});

it("deletes the resume with the profile", async () => {
  await createJohn();
  await StudentProfile.destroy({ where: { id: johnId } });
  expect(await Resume.count({ where: { studentId: johnId } })).toBe(0);
});
