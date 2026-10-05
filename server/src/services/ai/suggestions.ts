import { randomUUID } from "node:crypto";
import { z } from "zod";
import { type ResumeDocument, resumeDocumentSchema } from "../../schemas/resume";
import { type SuggestionChange, suggestionChangeSchema } from "../../schemas/suggestion";
import { applyChange } from "../resumeChanges";

// Stored with every generation; change it whenever the instructions or the answer format change.
export const suggestionsPromptVersion = "suggestions-v1";

// The text fields set_field may change, by section.
const textFields: Record<string, string[]> = {
  contact: ["location"],
  education: ["school", "degree", "major"],
  projects: ["name", "context"],
  experience: ["title", "organization", "location"],
};

const maxEdits = 3;

export const suggestionsInstructions = `You help a college student keep their resume current. You receive JSON with:
- "resume": the student's resume. Every item and bullet has an "id".
- "note": something new the student wrote, with its category.
- "earlierNote": when the note answers your earlier follow-up question, that question and the note it was about; otherwise null.

Propose up to ${maxEdits} edits that the note supports. Each edit is one of:
- replace_bullet: rewrite an existing bullet. section is "projects" or "experience"; set itemId and bulletId.
- append_bullet: add a bullet to an existing project or job. section is "projects" or "experience"; set itemId.
- set_field: change one text field. Allowed fields: contact location (itemId null); education school, degree, major; projects name, context; experience title, organization, location. Set itemId (except for contact) and field.
- add_item: add a skill or a course the resume doesn't list yet. section is "skills" or "coursework"; text is just its name, written as in the note.
Set unused fields (itemId, bulletId, field) to null.

Rules:
- Use only facts the student wrote. Never invent tools, titles, results, or numbers, and never add a number the student didn't write.
- quote: copy at least three words from the note (or the earlier note) that support the edit, exactly as written.
- Bullets: one sentence, under 30 words, starting with a past-tense verb, no "I".
- title: a short label for the edit, under 6 words, e.g. "Clarify your contribution".
- rationale: one sentence on why the edit helps an employer understand the student's experience.
- If the note is too vague to support an edit, return no edits.
- followUpQuestion: one short question about what the student personally did or which tools they used, if the answer would allow a better edit; otherwise null. Never ask about numbers or results. When earlierNote is not null, it must be null.`;

export const suggestionsAnswerSchema = z.strictObject({
  edits: z.array(
    z.strictObject({
      operation: z.enum(["replace_bullet", "append_bullet", "set_field", "add_item"]),
      section: z.enum(["contact", "education", "coursework", "skills", "projects", "experience"]),
      itemId: z.string().nullable(),
      bulletId: z.string().nullable(),
      field: z.string().nullable(),
      text: z.string(),
      quote: z.string(),
      title: z.string(),
      rationale: z.string(),
    })
  ),
  followUpQuestion: z.string().nullable(),
});

export type SuggestionsAnswer = z.infer<typeof suggestionsAnswerSchema>;
type Edit = SuggestionsAnswer["edits"][number];

interface SourceNote {
  id: string;
  body: string;
}

export function suggestionsInput(
  document: ResumeDocument,
  note: { category: string; body: string },
  earlierNote: { body: string; followUpQuestion: string | null } | null
): string {
  return JSON.stringify({
    resume: document,
    note: { category: note.category, text: note.body },
    earlierNote: earlierNote && { question: earlierNote.followUpQuestion, text: earlierNote.body },
  });
}

// Quotes are compared ignoring case, spacing, and curly quotes.
const normalize = (text: string) =>
  text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim().toLowerCase();

// Whether the text has the name as a whole word, so a skill like "R" or "C" isn't found inside "for" or "camera".
const namedIn = (text: string, name: string) =>
  new RegExp(`(^|[^a-z0-9])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z0-9])`).test(text);

const numbersIn = (text: string) =>
  (text.match(/\d+(?:[.,]\d+)*/g) ?? []).map((number) => String(Number(number.replace(/,/g, ""))));

// Every text value in the resume except IDs, whose digits aren't facts.
const textsIn = (value: unknown, key = ""): string[] => {
  if (typeof value === "string") return key === "id" ? [] : [value];
  if (Array.isArray(value)) return value.flatMap((child) => textsIn(child));
  if (value && typeof value === "object") return Object.entries(value).flatMap(([name, child]) => textsIn(child, name));
  return [];
};

type Item = { id: string; bullets?: { id: string; text: string }[] } & Record<string, unknown>;
const findItem = (document: ResumeDocument, section: string, itemId: string | null) =>
  (document[section as keyof ResumeDocument] as Item[] | undefined)?.find?.((item) => item.id === itemId);

// The change an edit describes, with the server's before value and new IDs; null when it isn't an allowed edit.
function toChange(edit: Edit, text: string, document: ResumeDocument): SuggestionChange | null {
  const { operation, section, itemId, bulletId, field } = edit;
  const bulletSection = section === "projects" || section === "experience";
  if (operation === "replace_bullet" && bulletSection) {
    const before = findItem(document, section, itemId)?.bullets?.find((bullet) => bullet.id === bulletId)?.text;
    if (before === undefined || before === text) return null;
    const target = { section, itemId: itemId!, bulletId: bulletId! };
    return { operation, target, beforeValue: before, proposedValue: text };
  }
  if (operation === "append_bullet" && bulletSection) {
    const target = { section, itemId: itemId! };
    return { operation, target, beforeValue: null, proposedValue: { id: randomUUID(), text } };
  }
  if (operation === "set_field" && field && textFields[section]?.includes(field)) {
    const owner = section === "contact" ? document.contact : findItem(document, section, itemId);
    const before = (owner as Record<string, unknown> | undefined)?.[field];
    if (before === undefined || before === text) return null;
    const target = section === "contact" ? { section, field } : { section, itemId: itemId!, field };
    return { operation, target, beforeValue: before, proposedValue: text } as SuggestionChange;
  }
  if (operation === "add_item" && (section === "skills" || section === "coursework")) {
    return { operation, target: { section }, beforeValue: null, proposedValue: { id: randomUUID(), name: text } };
  }
  return null;
}

export interface CheckedSuggestion {
  change: SuggestionChange;
  title: string;
  rationale: string;
  evidence: { noteId: string; excerpt: string }[];
}

/**
 * Keeps only the edits that are allowed, grounded in the student's notes, and apply cleanly to the resume.
 * Anything else is dropped rather than saved.
 */
export function checkEdits(edits: Edit[], document: ResumeDocument, notes: SourceNote[]): CheckedSuggestion[] {
  const knownNumbers = new Set([...notes.map((note) => note.body), ...textsIn(document)].flatMap(numbersIn));
  const checked: CheckedSuggestion[] = [];

  for (const edit of edits.slice(0, maxEdits)) {
    const text = edit.text.trim();
    const quote = edit.quote.trim();
    const title = edit.title.trim();
    const rationale = edit.rationale.trim();
    if (!text || !title || title.length > 80 || !rationale || rationale.length > 500) continue;

    // The quote must be real words from one of the notes, at least three of them.
    const source = notes.find((note) => normalize(note.body).includes(normalize(quote)));
    if (!source || quote.length > 1000 || normalize(quote).split(" ").length < 3) continue;
    if (numbersIn(text).some((number) => !knownNumbers.has(number))) continue;

    const change = toChange(edit, text, document);
    if (!change || !suggestionChangeSchema.safeParse(change).success) continue;
    try {
      if (!resumeDocumentSchema.safeParse(applyChange(document, change)).success) continue;
    } catch {
      continue; // the target doesn't exist, or the list is full
    }

    if (change.operation === "add_item") {
      // A new skill or course must be named in the note, and not already be on the resume or in this answer.
      const name = normalize(text);
      const listed = [
        ...(document[change.target.section] as { name: string }[]),
        ...checked.flatMap(({ change: earlier }) =>
          earlier.operation === "add_item" && earlier.target.section === change.target.section
            ? [earlier.proposedValue as { name: string }]
            : []
        ),
      ];
      if (!namedIn(normalize(source.body), name) || listed.some((item) => normalize(item.name) === name)) continue;
    }

    checked.push({ change, title, rationale, evidence: [{ noteId: source.id, excerpt: quote }] });
  }
  return checked;
}
