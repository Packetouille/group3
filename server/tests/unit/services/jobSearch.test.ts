import type { RoleLevel, Workplace } from "../../../src/database/models/jobMatch";
import type { JobSearchFilters } from "../../../src/schemas/resume";
import type { Posting } from "../../../src/services/jobBoards";
import { inSearchArea, pickBest } from "../../../src/services/jobSearch";

const posting = (
  places: string[],
  workplace: Workplace = "unknown",
  job: { title?: string; company?: string; roleLevel?: RoleLevel; publishedAt?: Date | null } = {}
): Posting => ({
  job: {
    source: "greenhouse",
    title: "Software Engineering Intern",
    company: "Acme Health",
    location: places[0] ?? null,
    workplace,
    roleLevel: "internship",
    sourceUrl: "https://example.com/job",
    descriptionText: "",
    publishedAt: null,
    ...job,
  },
  places,
  detailUrl: null,
});

const us: JobSearchFilters = { roleLevel: "internship", location: "US", openToRemote: true };
const usOnSite = { ...us, openToRemote: false };
const baltimore = { ...us, location: "Baltimore, MD" };

describe("inSearchArea", () => {
  it("finds US jobs from a country, a state, or a big job market", () => {
    for (const place of [
      "Baltimore, MD",
      "New York, Seattle, South San Francisco HQ",
      "Bellevue, Washington; Mountain View, California",
      "New York City",
      "Austin, TX (Hybrid)",
      "San Francisco, CA, US",
      "United States",
      "USA",
    ]) {
      expect([place, inSearchArea(posting([place]), usOnSite)]).toEqual([place, true]);
    }
    for (const place of [
      "London",
      "Toronto, ON",
      "Toronto, ON, CA",
      "Dublin",
      "Sydney, Australia",
      "Columbus Circle Ltd",
      "In-Office",
    ]) {
      expect([place, inSearchArea(posting([place]), usOnSite)]).toEqual([place, false]);
    }
    expect(inSearchArea(posting([]), usOnSite)).toBe(false);
  });

  it("finds other locations by name", () => {
    expect(inSearchArea(posting(["Baltimore, MD"]), { ...usOnSite, location: "baltimore" })).toBe(true);
    expect(inSearchArea(posting(["Towson, MD"]), { ...usOnSite, location: "Baltimore" })).toBe(false);
    expect(inSearchArea(posting(["London"]), { ...usOnSite, location: "London" })).toBe(true);
  });

  it("keeps remote jobs only for students open to remote, if they're open anywhere or where the student is", () => {
    expect(inSearchArea(posting(["Remote"], "remote"), us)).toBe(true);
    expect(inSearchArea(posting([], "remote"), us)).toBe(true);
    expect(inSearchArea(posting(["Remote - US"], "remote"), baltimore)).toBe(true);
    expect(inSearchArea(posting(["Remote", "US"], "remote"), us)).toBe(true);
    expect(inSearchArea(posting(["Remote - Canada"], "remote"), us)).toBe(false);
    expect(inSearchArea(posting(["Remote", "CA"], "remote"), us)).toBe(false);
    expect(inSearchArea(posting(["Remote - EMEA"], "remote"), us)).toBe(false);
    expect(inSearchArea(posting(["Remote - US"], "remote"), { ...us, location: "London" })).toBe(false);
    expect(inSearchArea(posting(["Remote - US"], "remote"), usOnSite)).toBe(false);
    expect(inSearchArea(posting(["Remote"], "remote"), usOnSite)).toBe(false);
  });

  it("uses a hybrid job's remote locations only for students open to remote", () => {
    const hybrid = posting(["New York, NY", "Remote (US)"], "hybrid");
    expect(inSearchArea(hybrid, baltimore)).toBe(true);
    expect(inSearchArea(hybrid, { ...baltimore, openToRemote: false })).toBe(false);
    expect(inSearchArea(posting(["London", "Remote (US)"], "hybrid"), usOnSite)).toBe(false);
    expect(inSearchArea(posting(["New York, NY", "Remote (Canada)"], "hybrid"), baltimore)).toBe(false);
    expect(inSearchArea(posting(["New York, NY"], "hybrid"), baltimore)).toBe(false);
  });
});

describe("pickBest", () => {
  const titles = (picked: Posting[]) => picked.map(({ job }) => `${job.title} at ${job.company}`);
  const job = (title: string, company: string, roleLevel: RoleLevel, publishedAt: Date | null = null) =>
    posting(["Baltimore, MD"], "onsite", { title, company, roleLevel, publishedAt });

  it("ranks by how much of the target role the title names, then by role level", () => {
    const picked = pickBest(
      [
        job("Marketing Intern", "Acme Health", "internship"),
        job("Software Developer Intern", "Northwind", "internship"),
        job("Senior Software Engineer", "Brightline", "other"),
        job("Software Engineering Intern", "Contoso", "internship"),
        job("Junior Software Engineer", "Fabrikam", "entry_level"),
      ],
      "internship",
      "Software engineering"
    );
    expect(titles(picked)).toEqual([
      "Software Engineering Intern at Contoso",
      "Software Developer Intern at Northwind",
      "Junior Software Engineer at Fabrikam",
      "Marketing Intern at Acme Health",
      "Senior Software Engineer at Brightline",
    ]);
  });

  it("ranks a senior job below every student-level job, even when its title matches", () => {
    const picked = pickBest(
      [
        job("Senior Software Engineer", "Brightline", "other"),
        job("Junior Web Developer", "Acme Health", "entry_level"),
      ],
      "internship",
      "Software engineering"
    );
    expect(titles(picked)).toEqual(["Junior Web Developer at Acme Health", "Senior Software Engineer at Brightline"]);
  });

  it("ranks jobs for high school students, or only for master's or PhD students, last", () => {
    const picked = pickBest(
      [
        job("2027 Summer Intern, MS/PhD, Software Engineer", "Waymo", "internship"),
        job("Master’s Software Engineering Internship", "Pinterest", "internship"),
        job("2027 Summer Intern, BS/MS, Software Engineering", "Rocket Lab", "internship"),
        job("Marketing Intern", "Acme Health", "internship"),
        job("Software Engineering Intern, Scrum Master team", "Northwind", "internship"),
      ],
      "internship",
      "Software engineering"
    );
    expect(titles(picked)).toEqual([
      "2027 Summer Intern, BS/MS, Software Engineering at Rocket Lab",
      "Software Engineering Intern, Scrum Master team at Northwind",
      "Marketing Intern at Acme Health",
      "2027 Summer Intern, MS/PhD, Software Engineer at Waymo",
      "Master’s Software Engineering Internship at Pinterest",
    ]);
    const highSchool = pickBest(
      [
        job("High School Internship, Software Engineering", "Stripe", "internship"),
        job("Marketing Intern", "Acme Health", "internship"),
      ],
      "internship",
      "Software engineering"
    );
    expect(titles(highSchool)).toEqual([
      "Marketing Intern at Acme Health",
      "High School Internship, Software Engineering at Stripe",
    ]);
  });

  it("treats the role level as a preference, not a filter", () => {
    const jobs = [
      job("Web Developer Intern", "Acme Health", "internship"),
      job("Junior Web Developer", "Brightline", "entry_level"),
    ];
    expect(titles(pickBest(jobs, "internship", "Web development"))).toEqual([
      "Web Developer Intern at Acme Health",
      "Junior Web Developer at Brightline",
    ]);
    expect(titles(pickBest(jobs, "entry_level", "Web development"))[0]).toBe("Junior Web Developer at Brightline");
    expect(titles(pickBest(jobs, "both", null))).toHaveLength(2);
  });

  it("picks each company's best fitting job first, then fills the rest, up to five", () => {
    const many = Array.from({ length: 6 }, (_, index) =>
      job(`Software Engineering Intern ${index}`, "Big Co", "internship")
    );
    const picked = pickBest(
      [
        ...many,
        job("Software Developer Intern", "Small Co", "internship"),
        // Not picked first: a senior job, one for another degree, and one that isn't the target role.
        job("Senior Software Engineer", "Senior Co", "other"),
        job("Software Engineering Intern, MS/PhD", "Grad Co", "internship"),
        job("Marketing Intern", "Marketing Co", "internship"),
      ],
      "internship",
      "Software engineering"
    );
    expect(titles(picked)).toEqual([
      "Software Engineering Intern 0 at Big Co",
      "Software Engineering Intern 1 at Big Co",
      "Software Engineering Intern 2 at Big Co",
      "Software Engineering Intern 3 at Big Co",
      "Software Developer Intern at Small Co",
    ]);
  });

  it("breaks ties with the newest posting first", () => {
    const picked = pickBest(
      [
        job("Data Analyst Intern", "Acme Health", "internship", null),
        job("Data Analyst Intern", "Northwind", "internship", new Date("2026-09-01")),
        job("Data Analyst Intern", "Brightline", "internship", new Date("2026-09-20")),
      ],
      "internship",
      "Data analysis"
    );
    expect(picked.map(({ job }) => job.company)).toEqual(["Brightline", "Northwind", "Acme Health"]);
  });
});
