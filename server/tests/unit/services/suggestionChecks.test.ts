import { randomUUID } from "node:crypto";
import { strictJsonSchema } from "../../../src/services/ai/openai";
import { checkEdits, type SuggestionsAnswer, suggestionsAnswerSchema } from "../../../src/services/ai/suggestions";
import { emptyResumeDocument, type ResumeDocument } from "../../../src/schemas/resume";

const ids = { project: randomUUID(), bullet: randomUUID(), job: randomUUID() };

const resume = (): ResumeDocument => ({
  ...emptyResumeDocument(),
  contact: { fullName: "John Doe", email: "", phone: "", location: "Baltimore, MD", links: [] },
  skills: [{ id: randomUUID(), name: "SQL" }],
  projects: [
    {
      id: ids.project,
      name: "Campus Inventory Tracker",
      context: "Class project",
      startMonth: "2026-08",
      endMonth: null,
      ongoing: true,
      technologies: ["React"],
      url: "",
      bullets: [{ id: ids.bullet, text: "Built an inventory web app." }],
    },
  ],
  experience: [
    {
      id: ids.job,
      title: "IT Help Desk Assistant",
      organization: "Towson University",
      location: "Towson, MD",
      startMonth: "2025-08",
      endMonth: null,
      current: true,
      bullets: [],
    },
  ],
});

const note = {
  id: randomUUID(),
  body: "I added barcode scanning to the “Campus Inventory Tracker” with the ZXing library and SQL in 2 weeks.",
};

type Edit = SuggestionsAnswer["edits"][number];
const edit = (overrides: Partial<Edit>): Edit => ({
  operation: "append_bullet",
  section: "projects",
  itemId: ids.project,
  bulletId: null,
  field: null,
  text: "Added barcode scanning with the ZXing library.",
  quote: "added barcode scanning to the",
  title: "Add a project detail",
  rationale: "Shows a feature you built.",
  ...overrides,
});

const kept = (edits: Edit[], notes = [note], document = resume()) =>
  checkEdits(edits, document, notes).map(({ change }) => change);

describe("the answer format", () => {
  it("is accepted by OpenAI's strict mode", () => {
    expect(() => strictJsonSchema(suggestionsAnswerSchema)).not.toThrow();
  });
});

describe("checkEdits", () => {
  it("keeps allowed, grounded edits, with the server's before values and new IDs", () => {
    const checked = checkEdits(
      [
        edit({}),
        edit({ operation: "replace_bullet", bulletId: ids.bullet, text: "Built an inventory tracker with barcode scanning." }),
        edit({ operation: "set_field", field: "context", text: "Class project with barcode scanning" }),
        edit({ operation: "add_item", section: "skills", itemId: null, text: "ZXing", quote: "with the ZXing library" }),
      ],
      resume(),
      [note]
    );
    expect(checked.map(({ change }) => change.operation)).toEqual(["append_bullet", "replace_bullet", "set_field"]);
    expect(checked[0]!.change.proposedValue).toEqual({ id: expect.any(String), text: "Added barcode scanning with the ZXing library." });
    expect(checked[1]!.change.beforeValue).toBe("Built an inventory web app.");
    expect(checked[2]!.change.beforeValue).toBe("Class project");
    expect(checked[0]!.evidence).toEqual([{ noteId: note.id, excerpt: "added barcode scanning to the" }]);
  });

  it("keeps a new skill named in the note, and at most three edits", () => {
    const skill = edit({ operation: "add_item", section: "skills", itemId: null, text: "ZXing", quote: "with the ZXing library" });
    expect(kept([skill])[0]).toMatchObject({ target: { section: "skills" }, proposedValue: { name: "ZXing" } });
    expect(kept([edit({}), edit({}), edit({}), edit({})])).toHaveLength(3);
  });

  it("compares quotes ignoring case, spacing, and curly quotes", () => {
    expect(kept([edit({ quote: 'to the   "campus inventory tracker"' })])).toHaveLength(1);
  });

  it("drops quotes that aren't in the note or are shorter than three words", () => {
    expect(kept([edit({ quote: "I built a mobile app for the library" })])).toEqual([]);
    expect(kept([edit({ quote: "barcode scanning" })])).toEqual([]);
  });

  it("drops edits whose target doesn't exist", () => {
    expect(kept([edit({ itemId: randomUUID() })])).toEqual([]);
    expect(kept([edit({ operation: "replace_bullet", bulletId: randomUUID() })])).toEqual([]);
    expect(kept([edit({ itemId: "p1" })])).toEqual([]);
  });

  it("drops edits that aren't allowed or don't fit the target", () => {
    expect(kept([edit({ operation: "set_field", field: "startMonth", text: "2026-09" })])).toEqual([]);
    expect(kept([edit({ operation: "set_field", field: "context", text: "x".repeat(201) })])).toEqual([]);
    expect(kept([edit({ operation: "add_item", section: "projects", itemId: null })])).toEqual([]);
    expect(kept([edit({ operation: "replace_bullet", bulletId: ids.bullet, text: "Built an inventory web app." })])).toEqual([]);
    expect(kept([edit({ title: "" })])).toEqual([]);
    const full = resume();
    full.projects[0]!.bullets = Array.from({ length: 20 }, (_, index) => ({ id: randomUUID(), text: `Bullet ${index}` }));
    expect(kept([edit({})], [note], full)).toEqual([]);
  });

  it("drops numbers the student didn't write, and keeps ones from the note or the resume", () => {
    expect(kept([edit({ text: "Added barcode scanning that cut check-in time by 40%." })])).toEqual([]);
    expect(kept([edit({ text: "Added barcode scanning in 2 weeks." })])).toHaveLength(1);
    expect(kept([edit({ text: "Added barcode scanning in August 2026." })])).toHaveLength(1);
  });

  it("drops a skill already on the resume, repeated in the answer, or not named in the note", () => {
    const skill = (name: string, quote = "the ZXing library and SQL") =>
      edit({ operation: "add_item", section: "skills", itemId: null, text: name, quote });
    expect(kept([skill("sql")])).toEqual([]);
    expect(kept([skill("ZXing"), skill("zxing")])).toHaveLength(1);
    expect(kept([skill("Kubernetes")])).toEqual([]);
    // Names count only as whole words: "C" isn't named by "scanning" or "Campus".
    expect(kept([skill("C", "added barcode scanning to the")])).toEqual([]);
    const statistics = { id: randomUUID(), body: "I finished Statistics 101 and used R and C++ for the final project." };
    const fromStatistics = (name: string) =>
      edit({ operation: "add_item", section: "skills", itemId: null, text: name, quote: "used R and C++ for" });
    expect(kept([fromStatistics("R"), fromStatistics("C++")], [statistics])).toHaveLength(2);
  });

  it("credits a quote from the earlier note the student was answering", () => {
    const earlier = { id: randomUUID(), body: "I finished our inventory tracker for Database Systems." };
    const checked = checkEdits([edit({ quote: "finished our inventory tracker" })], resume(), [note, earlier]);
    expect(checked[0]!.evidence).toEqual([{ noteId: earlier.id, excerpt: "finished our inventory tracker" }]);
  });
});
