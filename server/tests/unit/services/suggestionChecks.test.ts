import { randomUUID } from "node:crypto";
import { strictJsonSchema } from "../../../src/services/ai/openai";
import {
  checkEdits,
  type SuggestionsAnswer,
  suggestionsAnswerSchema,
  suggestionsInput,
} from "../../../src/services/ai/suggestions";
import { emptyResumeDocument, type ResumeDocument } from "../../../src/schemas/resume";

const ids = { project: randomUUID(), bullet: randomUUID(), job: randomUUID() };

const resume = (): ResumeDocument => ({
  ...emptyResumeDocument(),
  contact: {
    fullName: "John Doe",
    email: "john@example.com",
    phone: "410-555-0199",
    location: "Baltimore, MD",
    links: [],
  },
  coursework: [{ id: randomUUID(), name: "CS 101" }],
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
const skill = (name: string, quote = "the ZXing library and SQL") =>
  edit({ operation: "add_item", section: "skills", itemId: null, text: name, quote });
const rewrite = (text: string) => edit({ operation: "replace_bullet", bulletId: ids.bullet, text });
const setField = (section: Edit["section"], itemId: string | null, field: string, text: string, quote?: string) =>
  edit({ operation: "set_field", section, itemId, field, text, ...(quote && { quote }) });

const kept = (edits: Edit[], notes = [note], document = resume()) =>
  checkEdits(edits, document, notes).map(({ change }) => change);

describe("the request", () => {
  it("uses an answer format OpenAI's strict mode accepts", () => {
    expect(() => strictJsonSchema(suggestionsAnswerSchema)).not.toThrow();
  });

  it("sends only the contact location, not the student's other contact details", () => {
    const sent = JSON.parse(suggestionsInput(resume(), { category: "project", body: "Hi" }, null));
    expect(sent.resume.contact).toEqual({ location: "Baltimore, MD" });
  });
});

describe("checkEdits", () => {
  it("keeps allowed, grounded edits, with the server's before values and new IDs", () => {
    const checked = checkEdits(
      [
        edit({}),
        rewrite("Built an inventory tracker with barcode scanning."),
        setField("projects", ids.project, "context", "Class project with barcode scanning"),
      ],
      resume(),
      [note]
    );
    expect(checked.map(({ change }) => change.operation)).toEqual(["append_bullet", "replace_bullet", "set_field"]);
    expect(checked[0]!.change.proposedValue).toEqual({
      id: expect.any(String),
      text: "Added barcode scanning with the ZXing library.",
    });
    expect(checked[1]!.change.beforeValue).toBe("Built an inventory web app.");
    expect(checked[2]!.change.beforeValue).toBe("Class project");
    expect(checked[0]!.evidence).toEqual([{ noteId: note.id, excerpt: "added barcode scanning to the" }]);
  });

  it("keeps a new skill or course named in the notes, and at most three edits", () => {
    expect(kept([skill("ZXing", "with the ZXing library")])[0]).toMatchObject({
      target: { section: "skills" },
      proposedValue: { name: "ZXing" },
    });
    const course = { id: randomUUID(), body: "I finished Statistics 101 this semester." };
    const addCourse = edit({ operation: "add_item", section: "coursework", itemId: null, text: "Statistics 101" });
    addCourse.quote = "I finished Statistics 101";
    expect(kept([addCourse], [course])).toHaveLength(1);
    const appends = ["a", "b", "c", "d"].map((letter) => edit({ text: `Added barcode scanning (${letter}).` }));
    expect(kept(appends)).toHaveLength(3);
  });

  it("sets the contact location only when the note names it", () => {
    const moved = { id: randomUUID(), body: "I moved to Towson, MD for the fall semester." };
    const location = setField("contact", null, "location", "Towson, MD", "I moved to Towson");
    expect(kept([location], [moved])[0]).toMatchObject({
      target: { section: "contact", field: "location" },
      beforeValue: "Baltimore, MD",
    });
    expect(kept([location])).toEqual([]);
  });

  it("drops field values the note doesn't support, except a project's context", () => {
    expect(kept([setField("experience", ids.job, "title", "Senior Systems Engineer")])).toEqual([]);
    expect(kept([setField("experience", ids.job, "organization", "Google")])).toEqual([]);
  });

  it("compares quotes as whole words, ignoring case, spacing, and curly quotes", () => {
    expect(kept([edit({ quote: 'to the   "campus inventory tracker"' })])).toHaveLength(1);
    expect(kept([edit({ quote: "d barcode s" })])).toEqual([]);
  });

  it("drops quotes that aren't in the notes, are too short, or are too long", () => {
    expect(kept([edit({ quote: "I built a mobile app for the library" })])).toEqual([]);
    expect(kept([edit({ quote: "barcode scanning" })])).toEqual([]);
    expect(kept([edit({ quote: "x ".repeat(600) })], [{ id: note.id, body: "x ".repeat(600) }])).toEqual([]);
  });

  it("accepts a short answer quoted whole, and names a skill from either note", () => {
    const earlier = { id: randomUUID(), body: "I built the app with Expo." };
    const answer = { id: randomUUID(), body: "React Native" };
    expect(kept([skill("React Native", "React Native")], [answer, earlier])).toHaveLength(1);
    expect(kept([skill("Expo", "React Native")], [answer, earlier])).toHaveLength(1);
  });

  it("drops edits whose target doesn't exist or is in another section", () => {
    expect(kept([edit({ itemId: randomUUID() })])).toEqual([]);
    expect(kept([edit({ operation: "replace_bullet", bulletId: randomUUID() })])).toEqual([]);
    expect(kept([edit({ itemId: "p1" })])).toEqual([]);
    expect(kept([edit({ itemId: ids.job })])).toEqual([]);
  });

  it("drops edits that aren't allowed or don't fit", () => {
    expect(kept([setField("projects", ids.project, "startMonth", "2026-09")])).toEqual([]);
    expect(kept([setField("projects", ids.project, "context", "x".repeat(201))])).toEqual([]);
    expect(kept([edit({ operation: "add_item", section: "projects", itemId: null })])).toEqual([]);
    expect(kept([rewrite("Built an inventory web app.")])).toEqual([]);
    expect(kept([edit({ title: "" })])).toEqual([]);
    expect(kept([edit({ rationale: "x".repeat(501) })])).toEqual([]);
    expect(kept([edit({ text: `Added barcode scanning ${"and more ".repeat(40)}` })])).toEqual([]);
    const full = resume();
    full.projects[0]!.bullets = Array.from({ length: 20 }, (_, index) => ({ id: randomUUID(), text: `${index}` }));
    expect(kept([edit({})], [note], full)).toEqual([]);
  });

  it("cleans up spacing in the new text", () => {
    const [change] = kept([edit({ text: "Added barcode\n\n  scanning." })]);
    expect(change!.proposedValue).toMatchObject({ text: "Added barcode scanning." });
  });

  it("drops numbers the student didn't write, in digits or in words", () => {
    expect(kept([edit({ text: "Added barcode scanning that cut check-in time by 40%." })])).toEqual([]);
    expect(kept([edit({ text: "Added barcode scanning that cut check-in time by forty percent." })])).toEqual([]);
    expect(kept([edit({ text: "Added barcode scanning, which doubled check-in speed." })])).toEqual([]);
    expect(kept([edit({ text: "Added barcode scanning that cut check-in time by ４０%." })])).toEqual([]);
    expect(kept([edit({ text: "Added barcode scanning that made check-in 2x faster." })])).toEqual([]);
  });

  it("keeps numbers from the note or the resume's text, but not from dates or contact details", () => {
    expect(kept([edit({ text: "Added barcode scanning in 2 weeks." })])).toHaveLength(1);
    expect(kept([edit({ text: "Added barcode scanning, building on CS 101." })])).toHaveLength(1);
    expect(kept([edit({ text: "Added barcode scanning in August 2026." })])).toEqual([]);
    expect(kept([edit({ text: "Added barcode scanning for 555 items." })])).toEqual([]);
  });

  it("drops a skill already on the resume, repeated in the answer, or not named as a whole word", () => {
    expect(kept([skill("sql")])).toEqual([]);
    expect(kept([skill("ZXing"), skill("zxing")])).toHaveLength(1);
    expect(kept([skill("Kubernetes")])).toEqual([]);
    // "C" isn't named by "scanning" or "Campus".
    expect(kept([skill("C", "added barcode scanning to the")])).toEqual([]);
    const statistics = { id: randomUUID(), body: "I finished Statistics 101 and used R and C++ for my project." };
    const fromStatistics = (name: string) => skill(name, "used R and C++ for");
    expect(kept([fromStatistics("R"), fromStatistics("C++")], [statistics])).toHaveLength(2);
  });

  it("drops repeated or conflicting edits, and a bullet the item already has", () => {
    expect(kept([edit({}), edit({})])).toHaveLength(1);
    const rewrites = [rewrite("Built a barcode-scanning tracker."), rewrite("Built a tracker with scanning.")];
    expect(kept(rewrites)).toHaveLength(1);
    expect(kept([edit({ text: "built an inventory web app." })])).toEqual([]);
  });

  it("credits a quote from the earlier note the student was answering", () => {
    const earlier = { id: randomUUID(), body: "I finished our inventory tracker for Database Systems." };
    const fromEarlier = edit({ quote: "finished our inventory tracker" });
    const checked = checkEdits([fromEarlier], resume(), [note, earlier]);
    expect(checked[0]!.evidence).toEqual([{ noteId: earlier.id, excerpt: "finished our inventory tracker" }]);
  });
});
