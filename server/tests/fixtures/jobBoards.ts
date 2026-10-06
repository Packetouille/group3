import type { Employer } from "../../src/config/employers";

// Saved board responses, trimmed to the fields that matter, in the shape each API returned in October 2026.

export const testEmployers: Employer[] = [
  { company: "Acme Health", source: "greenhouse", board: "acmehealth" },
  { company: "Northwind", source: "lever", board: "northwind" },
  { company: "Brightline", source: "ashby", board: "brightline" },
];

export const boardUrls = {
  greenhouse: "https://boards-api.greenhouse.io/v1/boards/acmehealth/jobs",
  greenhouseJob: (id: number) => `https://boards-api.greenhouse.io/v1/boards/acmehealth/jobs/${id}`,
  lever: "https://api.lever.co/v0/postings/northwind?mode=json",
  ashby: "https://api.ashbyhq.com/posting-api/job-board/brightline",
};

export const greenhouseList = {
  jobs: [
    {
      absolute_url: "https://acmehealth.example.com/careers?gh_jid=101",
      data_compliance: [{ type: "gdpr", requires_consent: false }],
      internal_job_id: 9001,
      location: { name: "Baltimore, MD" },
      metadata: null,
      id: 101,
      updated_at: "2026-09-25T16:45:00-04:00",
      requisition_id: "ENG-1",
      title: "Software Engineering Intern (Summer 2027)",
      company_name: "Acme Health",
      first_published: "2026-09-20T10:00:00-04:00",
      language: "en",
    },
    {
      absolute_url: "https://acmehealth.example.com/careers?gh_jid=102",
      location: { name: "Baltimore, MD" },
      id: 102,
      title: "Senior Software Engineer",
      first_published: "2026-09-22T10:00:00-04:00",
    },
    {
      absolute_url: "https://acmehealth.example.com/careers?gh_jid=103",
      location: { name: "London" },
      id: 103,
      title: "Software Engineering Intern, London",
      first_published: "2026-09-21T10:00:00-04:00",
    },
    {
      absolute_url: "https://acmehealth.example.com/careers?gh_jid=104",
      location: { name: "Remote - US" },
      id: 104,
      title: "Marketing Intern",
      first_published: null,
    },
    // Not a web link: skipped.
    { absolute_url: "javascript:alert(1)", location: { name: "Baltimore, MD" }, id: 105, title: "Intern" },
  ],
  meta: { total: 5 },
};

export const greenhouseJob = {
  ...greenhouseList.jobs[0],
  content:
    "&lt;h2&gt;&lt;strong&gt;About the role&lt;/strong&gt;&lt;/h2&gt;\n&lt;p&gt;Build tools for clinics with React &amp;amp; SQL.&lt;/p&gt;" +
    "&lt;ul&gt;&lt;li&gt;Experience with React&lt;/li&gt;&lt;li&gt;Knowledge of SQL&lt;/li&gt;&lt;/ul&gt;" +
    "&lt;script&gt;track()&lt;/script&gt;&lt;p&gt;We&amp;rsquo;re in Baltimore.&lt;/p&gt;",
  departments: [{ id: 1, name: "Engineering" }],
  offices: [{ id: 2, name: "Baltimore", location: "Baltimore, MD" }],
};

export const leverPostings = [
  {
    additionalPlain: "Northwind is an equal opportunity employer.",
    additional: "<div>Northwind is an equal opportunity employer.</div>",
    categories: {
      commitment: "Internship",
      location: "Washington, DC",
      team: "Analytics",
      allLocations: ["Washington, DC", "Arlington, VA"],
    },
    createdAt: 1789912800000,
    descriptionPlain: "Join the analytics team.\n \nYou will work with real data.",
    description: "<div>Join the analytics team.</div>",
    id: "6ed76ce8-4156-4b60-b120-403538bd66cd",
    lists: [
      { text: "What you'll do", content: "\n<li>Build dashboards in Tableau</li>\n<li>Clean data with SQL</li>" },
    ],
    text: "Data Analyst Intern",
    country: "US",
    workplaceType: "hybrid",
    hostedUrl: "https://jobs.lever.co/northwind/6ed76ce8-4156-4b60-b120-403538bd66cd",
    applyUrl: "https://jobs.lever.co/northwind/6ed76ce8-4156-4b60-b120-403538bd66cd/apply",
  },
  {
    categories: { commitment: "Full-time", location: "Remote", allLocations: ["Remote"] },
    createdAt: 1789826400000,
    descriptionPlain: "Build internal tools.",
    lists: [],
    text: "Junior Software Developer",
    country: "CA",
    workplaceType: "remote",
    hostedUrl: "https://jobs.lever.co/northwind/canada-remote",
  },
  {
    categories: { commitment: "Full-time", location: "Washington, DC" },
    createdAt: 1789740000000,
    descriptionPlain: "",
    lists: [],
    text: "Data Engineer",
    country: "US",
    workplaceType: "onsite",
    hostedUrl: "https://jobs.lever.co/northwind/no-description",
  },
];

export const ashbyBoard = {
  apiVersion: "1",
  jobs: [
    {
      id: "34413f8d-26bf-4bbc-8ade-eb309a0e2245",
      title: " Junior Web Developer",
      department: "Engineering",
      team: "Web",
      employmentType: "FullTime",
      location: "Remote (US)",
      secondaryLocations: [],
      publishedAt: "2026-09-18T17:12:35.753+00:00",
      isListed: true,
      isRemote: true,
      workplaceType: "Remote",
      address: { postalAddress: { addressCountry: "United States" } },
      jobUrl: "https://jobs.ashbyhq.com/brightline/34413f8d-26bf-4bbc-8ade-eb309a0e2245",
      applyUrl: "https://jobs.ashbyhq.com/brightline/34413f8d-26bf-4bbc-8ade-eb309a0e2245/application",
      descriptionHtml: "<p>Build accessible web pages with JavaScript.</p>",
      descriptionPlain: "Build accessible web pages with JavaScript.",
    },
    {
      title: "Product Design Intern",
      employmentType: "Intern",
      location: "New York City",
      secondaryLocations: [{ location: "Remote (Canada)", address: { postalAddress: { addressCountry: "Canada" } } }],
      publishedAt: "2026-09-10T12:00:00.000+00:00",
      isListed: true,
      isRemote: false,
      workplaceType: "Hybrid",
      address: { postalAddress: { addressRegion: "NY", addressCountry: "USA", addressLocality: "New York City" } },
      jobUrl: "https://jobs.ashbyhq.com/brightline/product-design-intern",
      descriptionPlain: "Design screens for our web app.",
    },
    {
      title: "Software Engineering Intern",
      employmentType: "Intern",
      location: "Remote (US)",
      publishedAt: "2026-09-19T12:00:00.000+00:00",
      isListed: false,
      workplaceType: "Remote",
      jobUrl: "https://jobs.ashbyhq.com/brightline/unlisted",
      descriptionPlain: "An unlisted posting.",
    },
  ],
};
