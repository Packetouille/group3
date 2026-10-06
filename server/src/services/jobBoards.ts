import { z } from "zod";
import type { BoardSource, Employer } from "../config/employers";
import type { RoleLevel, Workplace } from "../database/models/jobMatch";
import { clean } from "./ai/text";

/** A job from a board: the job_matches fields, plus what the search needs to filter and finish it. */
export interface Posting {
  job: {
    source: BoardSource;
    title: string;
    company: string;
    location: string | null;
    workplace: Workplace;
    roleLevel: RoleLevel;
    sourceUrl: string;
    descriptionText: string;
    publishedAt: Date | null;
  };
  // Every location and country the board lists, for the location filter.
  places: string[];
  // Greenhouse lists jobs without their text, so it's downloaded from here only for the jobs kept.
  detailUrl: string | null;
}

const timeoutMs = 10_000;
// Keeps what a comparison sends to OpenAI bounded.
const maxDescription = 20_000;

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  return res.json();
}

const entities: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  bull: "•",
  middot: "·",
};

const decodeEntities = (text: string) =>
  text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (entity, code: string) => {
    if (!code.startsWith("#")) return entities[code.toLowerCase()] ?? entity;
    const point = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return point <= 0x10ffff ? String.fromCodePoint(point) : entity;
  });

export const htmlToText = (html: string) =>
  decodeEntities(
    html
      .replace(/\s+/g, " ")
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "")
      .replace(/<li\b[^>]*>/gi, "\n- ")
      .replace(/<(br|\/?p|\/div|\/h[1-6]|\/ul|\/ol|\/tr)\b[^>]*>/gi, "\n")
      .replace(/<[^>]*>/g, "")
  );

// Board text is untrusted: Postgres rejects NUL, and a lone surrogate isn't valid text.
const valid = (text: string) => text.replace(/\0|\p{Cs}/gu, "");
const line = (text: string | null | undefined) => (text ? clean(valid(text)) : "");
const paragraphs = (text: string) =>
  valid(text.slice(0, maxDescription))
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

const placesOf = (...values: (string | null | undefined)[]) => [...new Set(values.map(line).filter(Boolean))];

const dateOf = (value: string | number | null | undefined) => {
  const date = value == null ? null : new Date(value);
  return date && !Number.isNaN(date.getTime()) ? date : null;
};

const workplaceOf = (stated: string | null | undefined, places: string[]): Workplace => {
  const type = stated?.toLowerCase();
  if (type === "remote" || type === "hybrid" || type === "onsite") return type;
  const text = places.join(" ");
  if (/\bremote\b/i.test(text)) return "remote";
  if (/\bhybrid\b/i.test(text)) return "hybrid";
  return /\b(on-?site|in-office|in office)\b/i.test(text) ? "onsite" : "unknown";
};

// Checked in order: leadership first ("Head of Early Career Recruiting"), then the student levels, then other
// senior titles, so "Associate Product Manager (New Grad)" is entry level.
const levels: [RoleLevel, RegExp][] = [
  ["other", /\b(head of|director|vp|vice president|chief)\b/i],
  ["internship", /\b(intern|interns|internship|co-?op)\b/i],
  ["entry_level", /\b(new grad|graduate|university grad|entry[- ]level|junior|jr|early career|apprentice)\b/i],
  ["other", /\b(senior|sr|staff|principal|lead|manager|ii|iii|iv)\b/i],
];

export const roleLevelOf = (...texts: (string | null | undefined)[]): RoleLevel => {
  const text = texts.filter(Boolean).join(" | ");
  return levels.find(([, pattern]) => pattern.test(text))?.[0] ?? "unknown";
};

const httpUrl = z.url({ protocol: /^https?$/ });
const title = z.string().trim().min(1);
const optional = z.string().nullish();

// A board in an unexpected shape fails as a whole; a single odd job is skipped.
const jobsOf = <T extends z.ZodType>(list: unknown, schema: T): z.infer<T>[] =>
  z
    .array(z.unknown())
    .parse(list)
    .flatMap((item) => {
      const parsed = schema.safeParse(item);
      return parsed.success ? [parsed.data] : [];
    });

const greenhouseJob = z.object({
  id: z.number().int(),
  title,
  absolute_url: httpUrl,
  location: z.object({ name: optional }).nullish(),
  first_published: optional,
});

const greenhouseUrl = (board: string) => `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board)}/jobs`;

export function fromGreenhouse(json: unknown, { company, board }: Employer): Posting[] {
  const { jobs } = z.object({ jobs: z.unknown() }).parse(json);
  return jobsOf(jobs, greenhouseJob).map((job): Posting => {
    const places = placesOf(job.location?.name);
    return {
      job: {
        source: "greenhouse",
        title: line(job.title),
        company,
        location: places[0] ?? null,
        workplace: workplaceOf(null, places),
        roleLevel: roleLevelOf(job.title),
        sourceUrl: job.absolute_url,
        descriptionText: "",
        publishedAt: dateOf(job.first_published),
      },
      places,
      detailUrl: `${greenhouseUrl(board)}/${job.id}`,
    };
  });
}

const leverPosting = z.object({
  text: title,
  hostedUrl: httpUrl,
  categories: z
    .object({ location: optional, allLocations: z.array(z.string()).nullish(), commitment: optional })
    .nullish(),
  country: optional,
  workplaceType: optional,
  createdAt: z.number().nullish(),
  descriptionPlain: optional,
  lists: z.array(z.object({ text: z.string(), content: z.string() })).nullish(),
  additionalPlain: optional,
});

export function fromLever(json: unknown, { company }: Employer): Posting[] {
  return jobsOf(json, leverPosting)
    .map((posting): Posting => {
      const location = line(posting.categories?.location) || null;
      const places = placesOf(location, ...(posting.categories?.allLocations ?? []), posting.country);
      const lists = (posting.lists ?? []).map((list) => `${list.text}\n${htmlToText(list.content).trim()}`);
      return {
        job: {
          source: "lever",
          title: line(posting.text),
          company,
          location,
          workplace: workplaceOf(posting.workplaceType, places),
          roleLevel: roleLevelOf(posting.text, posting.categories?.commitment),
          sourceUrl: posting.hostedUrl,
          descriptionText: paragraphs(
            [posting.descriptionPlain, ...lists, posting.additionalPlain].filter(Boolean).join("\n\n")
          ),
          publishedAt: dateOf(posting.createdAt),
        },
        places,
        detailUrl: null,
      };
    })
    .filter(({ job }) => job.descriptionText);
}

const ashbyJob = z.object({
  title,
  jobUrl: httpUrl,
  isListed: z.boolean().nullish(),
  location: optional,
  secondaryLocations: z.array(z.object({ location: optional })).nullish(),
  address: z.object({ postalAddress: z.object({ addressCountry: optional }).nullish() }).nullish(),
  workplaceType: optional,
  isRemote: z.boolean().nullish(),
  employmentType: optional,
  publishedAt: optional,
  descriptionPlain: optional,
});

export function fromAshby(json: unknown, { company }: Employer): Posting[] {
  const { jobs } = z.object({ jobs: z.unknown() }).parse(json);
  return jobsOf(jobs, ashbyJob)
    .filter((job) => job.isListed !== false)
    .map((job): Posting => {
      const location = line(job.location) || null;
      const places = placesOf(
        location,
        job.address?.postalAddress?.addressCountry,
        ...(job.secondaryLocations ?? []).map((secondary) => secondary.location)
      );
      return {
        job: {
          source: "ashby",
          title: line(job.title),
          company,
          location,
          workplace: workplaceOf(job.workplaceType ?? (job.isRemote ? "remote" : null), places),
          roleLevel: roleLevelOf(job.title, job.employmentType),
          sourceUrl: job.jobUrl,
          descriptionText: paragraphs(job.descriptionPlain ?? ""),
          publishedAt: dateOf(job.publishedAt),
        },
        places,
        detailUrl: null,
      };
    })
    .filter(({ job }) => job.descriptionText);
}

const boards: Record<BoardSource, { url: (board: string) => string; convert: typeof fromGreenhouse }> = {
  greenhouse: { url: greenhouseUrl, convert: fromGreenhouse },
  lever: {
    url: (board) => `https://api.lever.co/v0/postings/${encodeURIComponent(board)}?mode=json`,
    convert: fromLever,
  },
  ashby: {
    url: (board) => `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(board)}`,
    convert: fromAshby,
  },
};

/** The employer's open jobs; throws if the board can't be downloaded or isn't in the expected shape. */
export async function downloadBoard(employer: Employer): Promise<Posting[]> {
  const { url, convert } = boards[employer.source];
  return convert(await getJson(url(employer.board)), employer);
}

/** The job to save with its posting text, which for Greenhouse is downloaded now. */
export async function withDescription({ job, detailUrl }: Posting): Promise<Posting["job"]> {
  if (!detailUrl) return job;
  const { content } = z.object({ content: z.string() }).parse(await getJson(detailUrl));
  // Greenhouse escapes the posting's HTML, so it's decoded once before the tags are removed.
  return { ...job, descriptionText: paragraphs(htmlToText(decodeEntities(content))) };
}
