import { isDeepStrictEqual } from "node:util";
import { type ResumeDocument, resumeLimits } from "../schemas/resume";
import type { SuggestionChange } from "../schemas/suggestion";
import { HttpException } from "../utils/httpExceptions";

type Item = { id: string; bullets?: { id: string; text: string }[] } & Record<string, unknown>;

const conflict = (reason: string) =>
  new HttpException(409, `${reason} Reload your resume and review the suggestion again.`);

/** The value to save: the proposal, or the student's edited text in place of the proposed text. */
export function approvedValue(change: SuggestionChange, editedText?: string): unknown {
  if (editedText === undefined) return change.proposedValue;
  if (change.operation === "append_bullet") return { ...change.proposedValue, text: editedText };
  if (change.operation === "add_item") {
    // Skills and coursework have one text field, the name; other added items can only be accepted as proposed.
    if (!["skills", "coursework"].includes(change.target.section)) {
      throw new HttpException(400, "This suggestion can't be edited. Accept or dismiss it.");
    }
    return { ...(change.proposedValue as object), name: editedText };
  }
  return editedText;
}

/**
 * Applies a suggestion's change to a copy of the document. A target that changed or no longer exists, or a
 * full list, is a 409; the caller still checks the result against resumeDocumentSchema.
 */
export function applyChange(document: ResumeDocument, change: SuggestionChange): ResumeDocument {
  const copy = structuredClone(document);
  const findItem = (section: Exclude<keyof ResumeDocument, "contact">, itemId: string) => {
    const item = (copy[section] as Item[]).find((candidate) => candidate.id === itemId);
    if (!item) throw conflict("That part of your resume no longer exists.");
    return item;
  };

  switch (change.operation) {
    case "set_field": {
      const { target } = change;
      const owner: Record<string, unknown> =
        target.section === "contact" ? copy.contact : findItem(target.section, target.itemId);
      if (!isDeepStrictEqual(owner[target.field], change.beforeValue)) {
        throw conflict("That part of your resume changed after the suggestion was made.");
      }
      owner[target.field] = change.proposedValue;
      break;
    }
    case "add_item": {
      const list = copy[change.target.section] as unknown[];
      if (list.length >= resumeLimits.items) throw conflict(`That section already has ${resumeLimits.items} items.`);
      list.push(change.proposedValue);
      break;
    }
    case "append_bullet": {
      const bullets = findItem(change.target.section, change.target.itemId).bullets!;
      if (bullets.length >= resumeLimits.bullets) {
        throw conflict(`That entry already has ${resumeLimits.bullets} bullets.`);
      }
      bullets.push(change.proposedValue);
      break;
    }
    case "replace_bullet": {
      const bullet = findItem(change.target.section, change.target.itemId).bullets!.find(
        (candidate) => candidate.id === change.target.bulletId
      );
      if (!bullet) throw conflict("That bullet no longer exists.");
      if (bullet.text !== change.beforeValue) throw conflict("That bullet changed after the suggestion was made.");
      bullet.text = change.proposedValue;
      break;
    }
  }
  return copy;
}
