import { z } from "zod";
import { targetLevels } from "./profile";

const id = z.uuid();
const text = z.string().max(200);
const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Use YYYY-MM").nullable();
const webUrl = z.union([z.literal(""), z.url({ protocol: /^https?$/ })]);
export const resumeLimits = { bullets: 20, items: 50 };
export const bulletSchema = z.strictObject({ id, text: z.string().max(1000) });
const bullets = z.array(bulletSchema).max(resumeLimits.bullets);
const list = <T extends z.ZodType>(item: T) => z.array(item).max(resumeLimits.items);

export const resumeDocumentSchema = z
  .strictObject({
    contact: z.strictObject({
      fullName: text,
      email: z.union([z.literal(""), z.email()]),
      phone: z.string().max(30),
      location: text,
      links: z.array(z.strictObject({ id, label: text, url: webUrl })).max(5),
    }),
    education: list(
      z.strictObject({
        id,
        school: text,
        degree: text,
        major: text,
        startMonth: month,
        endMonth: month,
        inProgress: z.boolean(),
      })
    ),
    coursework: list(z.strictObject({ id, name: text })),
    skills: list(z.strictObject({ id, name: text })),
    projects: list(
      z.strictObject({
        id,
        name: text,
        context: text,
        startMonth: month,
        endMonth: month,
        ongoing: z.boolean(),
        technologies: z.array(text).max(20),
        url: webUrl,
        bullets,
      })
    ),
    experience: list(
      z.strictObject({
        id,
        title: text,
        organization: text,
        location: text,
        startMonth: month,
        endMonth: month,
        current: z.boolean(),
        bullets,
      })
    ),
  })
  .refine((doc) => {
    // Suggestions target items by ID, so IDs must be unique across the document.
    const ids = [
      ...doc.contact.links,
      ...doc.education,
      ...doc.coursework,
      ...doc.skills,
      ...doc.projects.flatMap((project) => [project, ...project.bullets]),
      ...doc.experience.flatMap((job) => [job, ...job.bullets]),
    ].map((item) => item.id);
    return new Set(ids).size === ids.length;
  }, "Item IDs must be unique");

export type ResumeDocument = z.infer<typeof resumeDocumentSchema>;

// Any list entry (education, project, job, ...), with bullets when it has them.
export type ResumeItem = { id: string; bullets?: { id: string; text: string }[] } & Record<string, unknown>;

export const emptyResumeDocument = (): ResumeDocument => ({
  contact: { fullName: "", email: "", phone: "", location: "", links: [] },
  education: [],
  coursework: [],
  skills: [],
  projects: [],
  experience: [],
});

export const jobSearchFiltersSchema = z.strictObject({
  roleLevel: z.enum(targetLevels),
  location: z.string().trim().min(1).max(100),
  openToRemote: z.boolean(),
});

export type JobSearchFilters = z.infer<typeof jobSearchFiltersSchema>;

// Missing filters come from the profile.
export const jobSearchSchema = jobSearchFiltersSchema.partial().default({});

export type JobSearchInput = z.infer<typeof jobSearchSchema>;

export const lastJobSearchSchema = z.strictObject({
  batchId: id,
  searchedAt: z.iso.datetime(),
  resumeVersion: z.number().int().positive(),
  filters: jobSearchFiltersSchema,
  resultCount: z.number().int().nonnegative(),
});

export type LastJobSearch = z.infer<typeof lastJobSearchSchema>;

export const saveResumeSchema = z.strictObject({
  document: resumeDocumentSchema,
  // The version the client loaded; the save only applies if it is still current. The cap keeps version + 1 in the integer column.
  version: z.number().int().positive().max(2_147_483_646),
});

export type SaveResumeInput = z.infer<typeof saveResumeSchema>;
