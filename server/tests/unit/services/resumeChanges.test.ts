import { randomUUID } from "node:crypto";
import { emptyResumeDocument, type ResumeDocument } from "../../../src/schemas/resume";
import type { SuggestionChange } from "../../../src/schemas/suggestion";
import { applyChange, approvedValue } from "../../../src/services/resumeChanges";

const ids = { project: randomUUID(), bullet: randomUUID(), skill: randomUUID() };

const resume = (): ResumeDocument => ({
  ...emptyResumeDocument(),
  contact: { fullName: "John Doe", email: "", phone: "", location: "Baltimore, MD", links: [] },
  skills: [{ id: ids.skill, name: "SQL" }],
  projects: [
    {
      id: ids.project,
      name: "Campus Inventory Tracker",
      context: "Class project",
      startMonth: null,
      endMonth: null,
      ongoing: false,
      technologies: ["React"],
      url: "",
      bullets: [{ id: ids.bullet, text: "Built an inventory web app." }],
    },
  ],
});

const statusOf = (apply: () => unknown) => {
  try {
    apply();
    return 200;
  } catch (error) {
    return (error as { statusCode?: number }).statusCode;
  }
};

const replaceBullet: SuggestionChange = {
  operation: "replace_bullet",
  target: { section: "projects", itemId: ids.project, bulletId: ids.bullet },
  beforeValue: "Built an inventory web app.",
  proposedValue: "Built an inventory tracker with React and SQL.",
};

describe("applyChange", () => {
  it("sets a contact field or an item's field when it still has the value the suggestion saw", () => {
    const contact = applyChange(resume(), {
      operation: "set_field",
      target: { section: "contact", field: "location" },
      beforeValue: "Baltimore, MD",
      proposedValue: "Towson, MD",
    });
    expect(contact.contact.location).toBe("Towson, MD");
    const project = applyChange(resume(), {
      operation: "set_field",
      target: { section: "projects", itemId: ids.project, field: "context" },
      beforeValue: "Class project",
      proposedValue: "Database Systems · Class project",
    });
    expect(project.projects[0]!.context).toBe("Database Systems · Class project");
  });

  it("adds an item and appends a bullet", () => {
    const skill = { id: randomUUID(), name: "Git" };
    const added = applyChange(resume(), {
      operation: "add_item",
      target: { section: "skills" },
      beforeValue: null,
      proposedValue: skill,
    });
    expect(added.skills).toEqual([{ id: ids.skill, name: "SQL" }, skill]);
    const bullet = { id: randomUUID(), text: "Designed the database schema." };
    const appended = applyChange(resume(), {
      operation: "append_bullet",
      target: { section: "projects", itemId: ids.project },
      beforeValue: null,
      proposedValue: bullet,
    });
    expect(appended.projects[0]!.bullets.at(-1)).toEqual(bullet);
  });

  it("replaces a bullet's text and keeps its ID", () => {
    expect(applyChange(resume(), replaceBullet).projects[0]!.bullets).toEqual([
      { id: ids.bullet, text: "Built an inventory tracker with React and SQL." },
    ]);
  });

  it("returns 409 when the target changed or no longer exists", () => {
    const changed = resume();
    changed.projects[0]!.bullets[0]!.text = "Rewritten by the student.";
    expect(statusOf(() => applyChange(changed, replaceBullet))).toBe(409);
    const missingBullet = { ...replaceBullet, target: { ...replaceBullet.target, bulletId: randomUUID() } };
    expect(statusOf(() => applyChange(resume(), missingBullet))).toBe(409);
    const missingItem = { ...replaceBullet, target: { ...replaceBullet.target, itemId: randomUUID() } };
    expect(statusOf(() => applyChange(resume(), missingItem))).toBe(409);
    const staleField: SuggestionChange = {
      operation: "set_field",
      target: { section: "contact", field: "location" },
      beforeValue: "Towson, MD",
      proposedValue: "Columbia, MD",
    };
    expect(statusOf(() => applyChange(resume(), staleField))).toBe(409);
  });

  it("returns 409 for a full list", () => {
    const fullSkills = resume();
    fullSkills.skills = Array.from({ length: 50 }, (_, index) => ({ id: randomUUID(), name: `Skill ${index}` }));
    const addSkill: SuggestionChange = {
      operation: "add_item",
      target: { section: "skills" },
      beforeValue: null,
      proposedValue: { id: randomUUID(), name: "Git" },
    };
    expect(statusOf(() => applyChange(fullSkills, addSkill))).toBe(409);
    const fullBullets = resume();
    fullBullets.projects[0]!.bullets = Array.from({ length: 20 }, (_, index) => ({
      id: randomUUID(),
      text: `Bullet ${index}`,
    }));
    const appendBullet: SuggestionChange = {
      operation: "append_bullet",
      target: { section: "projects", itemId: ids.project },
      beforeValue: null,
      proposedValue: { id: randomUUID(), text: "One more." },
    };
    expect(statusOf(() => applyChange(fullBullets, appendBullet))).toBe(409);
  });

  it("leaves the original document unchanged", () => {
    const original = resume();
    applyChange(original, replaceBullet);
    expect(original).toEqual(resume());
  });
});

describe("approvedValue", () => {
  it("uses the proposal, or puts the edited text in its place and keeps the IDs", () => {
    expect(approvedValue(replaceBullet)).toBe("Built an inventory tracker with React and SQL.");
    expect(approvedValue(replaceBullet, "My own words.")).toBe("My own words.");
    const bullet = { id: randomUUID(), text: "AI text" };
    const appendBullet: SuggestionChange = {
      operation: "append_bullet",
      target: { section: "projects", itemId: ids.project },
      beforeValue: null,
      proposedValue: bullet,
    };
    expect(approvedValue(appendBullet, "My text")).toEqual({ id: bullet.id, text: "My text" });
    const skill = { id: randomUUID(), name: "Postgres" };
    const addSkill: SuggestionChange = {
      operation: "add_item",
      target: { section: "skills" },
      beforeValue: null,
      proposedValue: skill,
    };
    expect(approvedValue(addSkill, "PostgreSQL")).toEqual({ id: skill.id, name: "PostgreSQL" });
  });

  it("returns 400 for an edit of an added item that has more than a name", () => {
    const addProject: SuggestionChange = {
      operation: "add_item",
      target: { section: "projects" },
      beforeValue: null,
      proposedValue: { ...resume().projects[0]!, id: randomUUID() },
    };
    expect(statusOf(() => approvedValue(addProject, "My project"))).toBe(400);
    expect(approvedValue(addProject)).toBe(addProject.proposedValue);
  });
});
