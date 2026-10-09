import { expect, it } from "vitest";
import { formatWhen, jobWhere } from "../../src/utils/format";

// Local times, so the results don't depend on the time zone.
const now = new Date(2026, 9, 8, 18, 0);
const at = (...parts: [number, number, number, number, number]) => new Date(...parts).toISOString();

it.each([
  [at(2026, 9, 8, 14, 14), /^today at 2:14\sPM$/],
  [at(2026, 9, 1, 14, 30), /^Oct 1 at 2:30\sPM$/],
  [at(2025, 11, 31, 9, 5), /^Dec 31, 2025 at 9:05\sAM$/],
])("says when %s was", (iso, expected) => {
  expect(formatWhen(iso, now)).toMatch(expected);
});

it("says where a job is, leaving out what the board didn't say", () => {
  expect(jobWhere({ location: "Baltimore, MD", workplace: "hybrid" })).toBe("Baltimore, MD · Hybrid");
  expect(jobWhere({ location: null, workplace: "remote" })).toBe("Remote");
  expect(jobWhere({ location: "Towson, MD", workplace: "unknown" })).toBe("Towson, MD");
  expect(jobWhere({ location: null, workplace: "unknown" })).toBe("");
});
