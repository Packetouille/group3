import type { RoleLevel } from "../database/models/jobMatch";
import type { TargetLevel } from "../schemas/profile";
import type { JobSearchFilters } from "../schemas/resume";
import { namedIn, normalize } from "./ai/text";
import type { Posting } from "./jobBoards";

export const resultLimit = 5;

const usNames = ["us", "usa", "u.s.", "u.s.a.", "united states", "united states of america"];
// A place is in the US if it names the country, a state, or a big job market often listed without its state
// ("San Francisco, Seattle"). A heuristic: a smaller city listed on its own isn't recognized, and a foreign city
// with a two-letter region that's also a state code ("Tel Aviv, IL") is.
const usPlace =
  /(?<!\p{L})(united states|usa|us|u\.s|alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming|nyc|san francisco|bay area|silicon valley|seattle|austin|boston|chicago|los angeles|denver|atlanta|mountain view|palo alto|san jose|sunnyvale|menlo park|redwood city|san mateo|pittsburgh|philadelphia|miami|dallas|houston|baltimore|arlington)(?!\p{L})/iu;
// Not a code after another region, as in "Toronto, ON, CA" (Canada).
const usStateCode =
  /(?<!,\s*[A-Z]{2}),\s*(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC)\b/;

const isUs = (location: string) => usNames.includes(normalize(location));
const inUs = (place: string) => usPlace.test(place) || usStateCode.test(place);
const isRemote = (place: string) => /\bremote\b/i.test(place);
const anywhere = (place: string) => !place.replace(/remote|anywhere|worldwide|global|[^\p{L}\p{N}]/giu, "");

/** Whether the job is in the searched location, or remote somewhere that includes it (if the student is open to remote). */
export function inSearchArea({ job, places }: Posting, { location, openToRemote }: JobSearchFilters): boolean {
  const covers = (place: string) => (isUs(location) ? inUs(place) : namedIn(normalize(place), normalize(location)));
  if (job.workplace !== "remote" && places.some((place) => !isRemote(place) && covers(place))) return true;
  if (!openToRemote) return false;
  const regions = job.workplace === "remote" ? places : places.filter(isRemote);
  if (job.workplace !== "remote" && !regions.length) return false;
  return regions.every(anywhere) || regions.some((region) => covers(region) || (inUs(location) && inUs(region)));
}

const stopWords = new Set(["a", "an", "and", "at", "for", "in", "of", "on", "or", "the", "to", "with"]);
// Words are compared by their first five letters, so "engineering" matches "Engineer".
const stems = (text: string) =>
  normalize(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word && !stopWords.has(word))
    .map((word) => word.slice(0, 5));

// Titles for high school students, or for master's or PhD students only ("BS/MS" also takes undergraduates).
const wrongDegree = (title: string) =>
  /\bhigh school\b/.test(title) ||
  (/\b(ms|m\.s|phd|ph\.d|master's|masters|master of|mba|doctoral)\b/.test(title) &&
    !/\b(bs|b\.s|ba|bachelor's|bachelors|bachelor|undergrad|undergraduate)\b/.test(title));

/**
 * The best jobs, ranked by how much of the target role the title names plus the role level. The level is a
 * preference, not a filter: the wanted level scores highest, then other student levels and unlabeled jobs, and
 * senior jobs and jobs for another degree come after all of them.
 */
export function pickBest(
  postings: Posting[],
  roleLevel: TargetLevel,
  targetRole: string | null,
  limit = resultLimit
): Posting[] {
  const wanted = stems(targetRole ?? "");
  const levels: RoleLevel[] = roleLevel === "both" ? ["internship", "entry_level"] : [roleLevel];
  const rank = (posting: Posting) => {
    const { title, roleLevel: level } = posting.job;
    const words = new Set(stems(title));
    const titleMatch = wanted.length ? wanted.filter((stem) => words.has(stem)).length / wanted.length : 0;
    const levelScore = level === "other" || wrongDegree(normalize(title)) ? -1 : levels.includes(level) ? 1 : 0.5;
    return {
      posting,
      score: titleMatch + levelScore,
      // A student-level job that names the target role, if there is one.
      fits: levelScore > 0 && (titleMatch > 0 || !wanted.length),
      published: posting.job.publishedAt?.getTime() ?? 0,
    };
  };
  type Ranked = ReturnType<typeof rank>;
  const byRank = (a: Ranked, b: Ranked) => b.score - a.score || b.published - a.published;
  const ranked = postings.map(rank).sort(byRank);

  // Each company's best fitting job first, so one big board doesn't fill the list.
  const companies = new Set<string>();
  const firsts = ranked.filter(({ posting, fits }) => {
    if (!fits || companies.has(posting.job.company)) return false;
    companies.add(posting.job.company);
    return true;
  });
  return [...firsts, ...ranked.filter((entry) => !firsts.includes(entry))]
    .slice(0, limit)
    .sort(byRank)
    .map(({ posting }) => posting);
}
