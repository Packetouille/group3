import { act, screen, within } from "@testing-library/react";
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
  expect(within(dialog()).getByRole("button", { name: "Download PDF" })).toBeDisabled();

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

// jsdom has no layout: the sheet's height is its height at the largest size, scaled by its `--pt`.
function stubSheetHeight(heights: Record<string, number>) {
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(function (this: HTMLElement) {
    const template = this.dataset.template;
    const size = /calc\(([\d.]+)pt/.exec(this.style.getPropertyValue("--pt"))?.[1];
    return template && size ? (heights[template] * Number(size)) / 10.5 : 0;
  });
}

const ptAt = (size: number) => `calc(${size}pt / 10.5)`;

it.each([
  [900, 10.5],
  [1000, 10],
  [1030, 9.75],
  [1100, 9],
])("fits a resume %ipx tall at full size on one page at %fpt", async (height, size) => {
  stubSheetHeight({ modern: height, classic: height });
  server.use(http.get("/api/resume", () => ok(johnsResume)));
  const { user } = await openWorkspace();
  await user.click(screen.getByRole("button", { name: "Export resume" }));

  const sheet = await within(dialog()).findByRole("article");
  expect(sheet.style.getPropertyValue("--pt")).toBe(ptAt(size));
  expect(within(dialog()).getByText("US Letter · 1 page")).toBeInTheDocument();
  expect(within(dialog()).queryByText(/runs past one page/)).not.toBeInTheDocument();
  expect(within(dialog()).queryByText("Page 1 ends here")).not.toBeInTheDocument();
});

it("marks where the page ends when the resume runs past one page at the smallest size", async () => {
  stubSheetHeight({ modern: 1200, classic: 1200 });
  server.use(http.get("/api/resume", () => ok(johnsResume)));
  const { user } = await openWorkspace();
  await user.click(screen.getByRole("button", { name: "Export resume" }));

  const sheet = await within(dialog()).findByRole("article");
  expect(sheet.style.getPropertyValue("--pt")).toBe(ptAt(9));
  expect(within(dialog()).getByText("Page 1 ends here")).toBeInTheDocument();
  expect(
    within(dialog()).getByText(
      "Your resume runs past one page. Shorten a few bullets or remove an older entry in Your resume, then come back."
    )
  ).toBeInTheDocument();
  expect(within(dialog()).queryByText("US Letter · 1 page")).not.toBeInTheDocument();
  expect(within(dialog()).getByRole("button", { name: "Download PDF" })).toBeDisabled();
});

it("measures again from the largest size when the template changes", async () => {
  stubSheetHeight({ modern: 900, classic: 1000 });
  server.use(http.get("/api/resume", () => ok(johnsResume)));
  const { user } = await openWorkspace();
  await user.click(screen.getByRole("button", { name: "Export resume" }));

  const sheet = await within(dialog()).findByRole("article");
  expect(sheet.style.getPropertyValue("--pt")).toBe(ptAt(10.5));
  await user.click(within(dialog()).getByRole("radio", { name: "Classic" }));
  expect(sheet.style.getPropertyValue("--pt")).toBe(ptAt(10));
  await user.click(within(dialog()).getByRole("radio", { name: "Modern" }));
  expect(sheet.style.getPropertyValue("--pt")).toBe(ptAt(10.5));
});

const printCopy = () => document.querySelector<HTMLElement>("[data-print-copy] article");

it("downloads with the browser's print window, named for the resume, and puts the page title back", async () => {
  const titles: string[] = [];
  const print = vi.spyOn(window, "print").mockImplementation(() => titles.push(document.title));
  server.use(http.get("/api/resume", () => ok(johnsResume)));
  const { user } = await openWorkspace();
  await user.click(screen.getByRole("button", { name: "Export resume" }));
  await within(dialog()).findByRole("article");
  const title = document.title;

  await user.click(within(dialog()).getByRole("button", { name: "Download PDF" }));
  expect(print).toHaveBeenCalledTimes(1);
  expect(titles).toEqual(["John Doe Resume"]);
  act(() => void window.dispatchEvent(new Event("afterprint")));
  expect(document.title).toBe(title);
});

it("prints the chosen template at the size the preview settled on", async () => {
  stubSheetHeight({ modern: 900, classic: 1000 });
  server.use(http.get("/api/resume", () => ok(johnsResume)));
  const { user } = await openWorkspace();
  await user.click(screen.getByRole("button", { name: "Export resume" }));
  await within(dialog()).findByRole("article");
  expect(printCopy()).toHaveAttribute("data-template", "modern");
  expect(printCopy()?.style.getPropertyValue("--pt")).toBe(ptAt(10.5));

  await user.click(within(dialog()).getByRole("radio", { name: "Classic" }));
  expect(printCopy()).toHaveAttribute("data-template", "classic");
  expect(printCopy()?.style.getPropertyValue("--pt")).toBe(ptAt(10));
  expect(printCopy()).toHaveTextContent(/^John Doe/);
});

it("keeps the page's size while printing hides the preview", async () => {
  let resized = () => {};
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe() {}
      disconnect() {}
    }
  );
  stubSheetHeight({ modern: 1000, classic: 1000 });
  server.use(http.get("/api/resume", () => ok(johnsResume)));
  const { user } = await openWorkspace();
  await user.click(screen.getByRole("button", { name: "Export resume" }));
  await within(dialog()).findByRole("article");
  expect(printCopy()?.style.getPropertyValue("--pt")).toBe(ptAt(10));

  // Printing hides the dialog, so the preview measures as empty and its size changes.
  vi.spyOn(Element.prototype, "checkVisibility").mockReturnValue(false);
  stubSheetHeight({ modern: 0, classic: 0 });
  act(() => resized());
  expect(printCopy()?.style.getPropertyValue("--pt")).toBe(ptAt(10));
});
