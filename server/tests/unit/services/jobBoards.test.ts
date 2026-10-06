import {
  downloadBoard,
  fromAshby,
  fromGreenhouse,
  fromLever,
  htmlToText,
  roleLevelOf,
  withDescription,
} from "../../../src/services/jobBoards";
import {
  ashbyBoard,
  boardUrls,
  greenhouseJob,
  greenhouseList,
  leverPostings,
  testEmployers,
} from "../../fixtures/jobBoards";

const [acme, northwind, brightline] = testEmployers as [
  (typeof testEmployers)[0],
  (typeof testEmployers)[0],
  (typeof testEmployers)[0],
];
const fetchMock = jest.spyOn(global, "fetch");

// A test that forgets to answer a download fails instead of reaching a real board.
beforeEach(() => fetchMock.mockReset().mockRejectedValue(new Error("Tests don't download real boards")));

describe("fromGreenhouse", () => {
  it("converts the job list, skipping a job with a link that isn't http(s)", () => {
    const postings = fromGreenhouse(greenhouseList, acme);
    expect(postings.map(({ job }) => job.title)).toEqual([
      "Software Engineering Intern (Summer 2027)",
      "Senior Software Engineer",
      "Software Engineering Intern, London",
      "Marketing Intern",
    ]);
    expect(postings[0]).toEqual({
      job: {
        source: "greenhouse",
        title: "Software Engineering Intern (Summer 2027)",
        company: "Acme Health",
        location: "Baltimore, MD",
        workplace: "unknown",
        roleLevel: "internship",
        sourceUrl: "https://acmehealth.example.com/careers?gh_jid=101",
        descriptionText: "",
        publishedAt: new Date("2026-09-20T14:00:00Z"),
      },
      places: ["Baltimore, MD"],
      detailUrl: boardUrls.greenhouseJob(101),
    });
    expect(postings.map(({ job }) => [job.workplace, job.roleLevel, job.publishedAt === null])).toEqual([
      ["unknown", "internship", false],
      ["unknown", "other", false],
      ["unknown", "internship", false],
      ["remote", "internship", true],
    ]);
  });

  it("skips a job with an empty or overlong title", () => {
    const titled = (title: string) => fromGreenhouse({ jobs: [{ ...greenhouseList.jobs[0], title }] }, acme);
    expect(titled("x".repeat(500))).toHaveLength(1);
    expect(titled("x".repeat(501))).toEqual([]);
    expect(titled("  ")).toEqual([]);
  });

  it("splits a location field that lists several places, and doesn't call a job with an office remote", () => {
    const [posting] = fromGreenhouse(
      { jobs: [{ ...greenhouseList.jobs[0], location: { name: "San Francisco, CA, US; Remote, US" } }] },
      acme
    );
    expect(posting!.places).toEqual(["San Francisco, CA, US", "Remote, US"]);
    expect(posting!.job).toMatchObject({ location: "San Francisco, CA, US; Remote, US", workplace: "unknown" });
  });

  it("downloads the posting text only when asked, decoding Greenhouse's escaped HTML", async () => {
    fetchMock.mockResolvedValue(Response.json(greenhouseJob));
    const job = await withDescription(fromGreenhouse(greenhouseList, acme)[0]!);
    expect(fetchMock).toHaveBeenCalledWith(boardUrls.greenhouseJob(101), expect.anything());
    expect(job.descriptionText).toBe(
      "About the role\n\nBuild tools for clinics with React & SQL.\n\n- Experience with React\n- Knowledge of SQL\n\nWe’re in Baltimore."
    );
  });
});

describe("fromLever", () => {
  it("converts postings with their lists and closing text, and skips one without text", () => {
    const postings = fromLever(leverPostings, northwind);
    expect(postings.map(({ job }) => job.title)).toEqual(["Data Analyst Intern", "Junior Software Developer"]);
    expect(postings[0]).toEqual({
      job: {
        source: "lever",
        title: "Data Analyst Intern",
        company: "Northwind",
        location: "Washington, DC",
        workplace: "hybrid",
        roleLevel: "internship",
        sourceUrl: "https://jobs.lever.co/northwind/6ed76ce8-4156-4b60-b120-403538bd66cd",
        descriptionText:
          "Join the analytics team.\n\nYou will work with real data.\n\nWhat you'll do\n- Build dashboards in Tableau\n- Clean data with SQL\n\nNorthwind is an equal opportunity employer.",
        publishedAt: new Date("2026-09-20T14:00:00Z"),
      },
      places: ["Washington, DC", "Arlington, VA", "US"],
      detailUrl: null,
    });
    expect(postings[1]!.job).toMatchObject({ workplace: "remote", roleLevel: "entry_level" });
    expect(postings[1]!.places).toEqual(["Remote", "CA"]);
  });

  it("uses the commitment for the role level", () => {
    const [posting] = fromLever(
      [{ ...leverPostings[0], text: "Data Analyst", categories: { commitment: "Intern" } }],
      northwind
    );
    expect(posting!.job.roleLevel).toBe("internship");
  });

  it("leaves out a date the database can't store", () => {
    const [posting] = fromLever([{ ...leverPostings[0], createdAt: -8.64e15 }], northwind);
    expect(posting!.job.publishedAt).toBeNull();
  });
});

describe("fromAshby", () => {
  it("converts listed jobs, with the address country and other locations as places", () => {
    const postings = fromAshby(ashbyBoard, brightline);
    expect(postings.map(({ job }) => job.title)).toEqual(["Junior Web Developer", "Product Design Intern"]);
    expect(postings[0]).toEqual({
      job: {
        source: "ashby",
        title: "Junior Web Developer",
        company: "Brightline",
        location: "Remote (US)",
        workplace: "remote",
        roleLevel: "entry_level",
        sourceUrl: "https://jobs.ashbyhq.com/brightline/34413f8d-26bf-4bbc-8ade-eb309a0e2245",
        descriptionText: "Build accessible web pages with JavaScript.",
        publishedAt: new Date("2026-09-18T17:12:35.753Z"),
      },
      places: ["Remote (US)", "United States"],
      detailUrl: null,
    });
    expect(postings[1]!.job).toMatchObject({ workplace: "hybrid", roleLevel: "internship" });
    expect(postings[1]!.places).toEqual(["New York City", "USA", "Remote (Canada)"]);
  });

  it("cleans posting text: no NUL or broken characters, tidy spacing, and a length cap", () => {
    const job = (descriptionPlain: string) =>
      fromAshby({ jobs: [{ ...ashbyBoard.jobs[0], descriptionPlain }] }, brightline)[0]?.job.descriptionText;
    expect(job("Line\u0000 one \ud800\r\n\n\n\n  Line\t two  ")).toBe("Line one\n\nLine two");
    expect(job("x".repeat(30_000))).toHaveLength(20_000);
    expect(job("  \n ")).toBeUndefined();
  });
});

it("rejects a board in an unexpected shape, so the search skips it", () => {
  expect(() => fromGreenhouse({ error: "not found" }, acme)).toThrow();
  expect(() => fromLever({ jobs: [] }, northwind)).toThrow();
  expect(() => fromAshby([], brightline)).toThrow();
});

describe("htmlToText", () => {
  it("keeps the text, line breaks, and list items, and decodes entities", () => {
    expect(
      htmlToText("<div>A&nbsp;&amp;&#32;B&#x2019;s</div><br/><ul><li>One</li><li>Two</li></ul><style>p{}</style>")
    ).toBe("A & B’s\n\n\n- One\n- Two\n");
    expect(htmlToText("&unknown; &#99999999;")).toBe("&unknown; &#99999999;");
  });

  it("reads at most 100,000 characters of HTML, and stays fast on broken HTML", () => {
    expect(htmlToText("x".repeat(150_000))).toHaveLength(100_000);
    const started = Date.now();
    htmlToText("<".repeat(200_000));
    htmlToText("<script ".repeat(40_000));
    htmlToText("<li".repeat(100_000));
    expect(Date.now() - started).toBeLessThan(1_000);
  });
});

describe("roleLevelOf", () => {
  it.each([
    ["Software Engineering Intern", "internship"],
    ["Electrical Engineering Co-op", "internship"],
    ["Software Engineer, New Grad (2027)", "entry_level"],
    ["Junior Web Developer", "entry_level"],
    ["Software Engineer, Early Career", "entry_level"],
    ["Senior Software Engineer", "other"],
    ["Software Engineer II", "other"],
    ["Head of Early Career Recruiting", "other"],
    ["Quantitative Trader – 2027 Grads", "entry_level"],
    ["Associate Product Manager (New Grad)", "entry_level"],
    ["Product Manager Intern", "internship"],
    ["Manager, Software Engineering", "other"],
    ["Lead Internal Events Strategist", "other"],
    ["Software Engineer", "unknown"],
    ["International Payroll Analyst", "unknown"],
  ])("%s is %s", (title, level) => {
    expect(roleLevelOf(title)).toBe(level);
  });
});

describe("downloadBoard", () => {
  it("downloads each source's job list from its public API", async () => {
    fetchMock.mockImplementation(async (url) =>
      Response.json(
        { [boardUrls.greenhouse]: greenhouseList, [boardUrls.lever]: leverPostings, [boardUrls.ashby]: ashbyBoard }[
          String(url)
        ]
      )
    );
    expect(await downloadBoard(acme)).toHaveLength(4);
    expect(await downloadBoard(northwind)).toHaveLength(2);
    expect(await downloadBoard(brightline)).toHaveLength(2);
    expect(fetchMock.mock.calls.every(([, init]) => init?.signal instanceof AbortSignal)).toBe(true);
  });

  it("fails when the board can't be downloaded", async () => {
    fetchMock.mockResolvedValue(new Response("Not found", { status: 404 }));
    await expect(downloadBoard(acme)).rejects.toThrow(/404/);
  });
});
