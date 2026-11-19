import { screen, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { expect, it, vi } from "vitest";
import App from "../../src/App";
import type { Resume } from "../../src/store/api/resumeApi";
import { renderWithProviders } from "../render";
import { emptyResume, server } from "../server";

const ok = (data: unknown) => HttpResponse.json({ success: true, data });
const failure = (status: number, message: string) =>
  HttpResponse.json({ success: false, error: "Error", message }, { status });
const held = () => {
  let release = () => {};
  const response = new Promise<void>((resolve) => (release = resolve));
  return { response, release };
};

const johnsResume: Resume = {
  document: {
    contact: {
      fullName: "John Doe",
      email: "john@example.com",
      phone: "",
      location: "Baltimore, MD",
      links: [{ id: "github", label: "GitHub", url: "https://www.github.com/johndoe/" }],
    },
    education: [
      {
        id: "towson",
        school: "Towson University",
        degree: "B.S.",
        major: "Computer Science",
        startMonth: "2023-08",
        endMonth: "2027-05",
        inProgress: true,
      },
    ],
    coursework: [
      { id: "dsa", name: "Data Structures" },
      { id: "db", name: "Database Systems" },
    ],
    skills: [
      { id: "sql", name: "SQL" },
      { id: "react", name: "React" },
    ],
    projects: [
      {
        id: "tracker",
        name: "Campus Inventory Tracker",
        context: "Class project",
        startMonth: "2026-08",
        endMonth: "2026-09",
        ongoing: false,
        technologies: ["React", "SQL"],
        url: "",
        bullets: [
          { id: "tracker-1", text: "Built an inventory web app for a class project." },
          { id: "tracker-2", text: "" },
        ],
      },
      // Blank but for its dates, so it's left out.
      {
        id: "blank",
        name: "",
        context: "",
        startMonth: "2025-01",
        endMonth: null,
        ongoing: false,
        technologies: [],
        url: "",
        bullets: [],
      },
    ],
    experience: [
      {
        id: "help-desk",
        title: "IT Help Desk Assistant",
        organization: "Towson University",
        location: "",
        startMonth: "2025-08",
        endMonth: null,
        current: true,
        bullets: [{ id: "help-1", text: "Help troubleshoot computer and account issues." }],
      },
    ],
  },
  version: 2,
  savedAt: "2026-10-01T18:14:00.000Z",
};

const dialog = () => screen.getByRole("dialog", { name: "A clean resume. A confident next step." });

async function openWorkspace() {
  const rendered = renderWithProviders(<App />, { route: "/workspace" });
  await screen.findByRole("button", { name: "Export resume" });
  return rendered;
}

it("opens from Export resume and Preview resume, with the saved resume in order and blanks left out", async () => {
  server.use(http.get("/api/resume", () => ok(johnsResume)));
  const { user } = await openWorkspace();
  await user.click(screen.getByRole("button", { name: "Export resume" }));

  const sheet = await within(dialog()).findByRole("article");
  expect(
    within(sheet)
      .getAllByRole("heading")
      .map((heading) => heading.textContent)
  ).toEqual(["John Doe", "Education", "Skills", "Projects", "Experience"]);
  expect(sheet).toHaveTextContent(
    [
      "John Doe",
      "Baltimore, MD · john@example.com · github.com/johndoe",
      "Education",
      "Towson University",
      "Expected May 2027",
      "B.S. Computer Science",
      "Coursework: Data Structures, Database Systems",
      "Skills",
      "SQL · React",
      "Projects",
      "Campus Inventory Tracker",
      "Aug – Sep 2026",
      "React, SQL · Class project",
      "Built an inventory web app for a class project.",
      "Experience",
      "IT Help Desk Assistant",
      "Aug 2025 – Present",
      "Towson University",
      "Help troubleshoot computer and account issues.",
    ].join(""),
    { normalizeWhitespace: false }
  );
  expect(within(sheet).getAllByRole("listitem")).toHaveLength(2);
  expect(within(sheet).getByRole("link", { name: "github.com/johndoe" })).toHaveAttribute(
    "href",
    "https://www.github.com/johndoe/"
  );
  expect(within(dialog()).getByText(/^Your saved resume, as of Oct 1/)).toBeInTheDocument();

  vi.mocked(HTMLDialogElement.prototype.showModal).mockClear();
  const resumePanel = screen.getByRole("region", { name: "Your resume" });
  await user.click(within(resumePanel).getByRole("button", { name: "Preview resume" }));
  expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalledTimes(1);
});

it("switches between the Modern and Classic templates", async () => {
  server.use(http.get("/api/resume", () => ok(johnsResume)));
  const { user } = await openWorkspace();
  await user.click(screen.getByRole("button", { name: "Export resume" }));

  await within(dialog()).findByRole("article");
  const modern = within(dialog()).getByRole("radio", { name: "Modern" });
  const classic = within(dialog()).getByRole("radio", { name: "Classic" });
  expect(modern).toBeChecked();
  expect(within(dialog()).getByRole("article")).toHaveAttribute("data-template", "modern");

  await user.click(classic);
  expect(classic).toBeChecked();
  expect(modern).not.toBeChecked();
  expect(within(dialog()).getByRole("article")).toHaveAttribute("data-template", "classic");
});

it("shows the resume loading, then the resume", async () => {
  const load = held();
  server.use(
    http.get("/api/resume", async () => {
      await load.response;
      return ok(johnsResume);
    })
  );
  const { user } = await openWorkspace();
  await user.click(screen.getByRole("button", { name: "Export resume" }));
  expect(within(dialog()).getByRole("status")).toHaveTextContent("Loading your resume");

  load.release();
  expect(await within(dialog()).findByRole("article")).toHaveTextContent(/^John Doe/);
});

it("shows a failed load with Retry, which loads the resume", async () => {
  let fail = true;
  server.use(
    http.get("/api/resume", () => (fail ? failure(500, "Something went wrong on our end.") : ok(johnsResume)))
  );
  const { user } = await openWorkspace();
  await user.click(screen.getByRole("button", { name: "Export resume" }));
  expect(await within(dialog()).findByRole("alert")).toHaveTextContent("Something went wrong on our end.");

  fail = false;
  await user.click(within(dialog()).getByRole("button", { name: "Retry" }));
  expect(await within(dialog()).findByRole("article")).toHaveTextContent(/^John Doe/);
});

it("says when the resume is empty", async () => {
  server.use(http.get("/api/resume", () => ok(emptyResume)));
  const { user } = await openWorkspace();
  await user.click(screen.getByRole("button", { name: "Export resume" }));
  expect(await within(dialog()).findByText("Your resume is empty.")).toBeInTheDocument();
  expect(within(dialog()).getByText("Add your details in Your resume first.")).toBeInTheDocument();
  expect(within(dialog()).queryByRole("article")).not.toBeInTheDocument();
});
