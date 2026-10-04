import { randomUUID } from "node:crypto";
import { evidenceSchema, suggestionChangeSchema } from "../../../src/schemas/suggestion";

const itemId = randomUUID();
const parses = (change: unknown) => suggestionChangeSchema.safeParse(change).success;

describe("suggestionChangeSchema", () => {
  it("accepts each operation", () => {
    expect(
      parses({
        operation: "set_field",
        target: { section: "contact", field: "location" },
        beforeValue: "",
        proposedValue: "Baltimore, MD",
      })
    ).toBe(true);
    expect(
      parses({
        operation: "add_item",
        target: { section: "skills" },
        beforeValue: null,
        proposedValue: { id: randomUUID(), name: "SQL" },
      })
    ).toBe(true);
    expect(
      parses({
        operation: "append_bullet",
        target: { section: "projects", itemId },
        beforeValue: null,
        proposedValue: { id: randomUUID(), text: "Designed the database schema." },
      })
    ).toBe(true);
    expect(
      parses({
        operation: "replace_bullet",
        target: { section: "experience", itemId, bulletId: randomUUID() },
        beforeValue: "Helped students.",
        proposedValue: "Helped students troubleshoot computer and account issues.",
      })
    ).toBe(true);
  });

  it("rejects fields that can't be changed, even with values that fit them", () => {
    const changes = [
      { target: { section: "projects", itemId, field: "id" }, beforeValue: randomUUID(), proposedValue: randomUUID() },
      { target: { section: "projects", itemId, field: "bullets" }, beforeValue: [], proposedValue: [] },
      { target: { section: "contact", field: "links" }, beforeValue: [], proposedValue: [] },
      { target: { section: "projects", itemId, field: "constructor" }, beforeValue: "", proposedValue: "x" },
    ];
    for (const change of changes) expect(parses({ operation: "set_field", ...change })).toBe(false);
  });

  it("rejects clearing a field", () => {
    const target = { section: "experience", itemId, field: "endMonth" };
    expect(parses({ operation: "set_field", target, beforeValue: "2025-05", proposedValue: null })).toBe(false);
  });

  it("rejects values that don't fit the field or section", () => {
    const target = { section: "projects", itemId, field: "startMonth" };
    expect(parses({ operation: "set_field", target, beforeValue: null, proposedValue: "Aug 2026" })).toBe(false);
    const addSkill = { operation: "add_item", target: { section: "skills" }, beforeValue: null, proposedValue: {} };
    expect(parses(addSkill)).toBe(false);
  });

  it("rejects targets that don't match the operation", () => {
    const bullet = { id: randomUUID(), text: "Did a thing." };
    const target = { section: "skills", itemId };
    expect(parses({ operation: "append_bullet", target, beforeValue: null, proposedValue: bullet })).toBe(false);
    expect(
      parses({
        operation: "set_field",
        target: { section: "contact", itemId, field: "location" },
        beforeValue: "",
        proposedValue: "Baltimore, MD",
      })
    ).toBe(false);
  });
});

describe("evidenceSchema", () => {
  it("requires at least one non-empty excerpt", () => {
    expect(evidenceSchema.safeParse([{ noteId: randomUUID(), excerpt: "using React and SQL" }]).success).toBe(true);
    expect(evidenceSchema.safeParse([]).success).toBe(false);
    expect(evidenceSchema.safeParse([{ noteId: randomUUID(), excerpt: "" }]).success).toBe(false);
  });
});
