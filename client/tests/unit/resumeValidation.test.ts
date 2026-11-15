import { expect, it } from "vitest";
import { emptyResume } from "../server";
import { formatPhone, isEmail, isPhone, isWebUrl, resumeErrors } from "../../src/utils/resumeValidation";

it.each([
  ["name@example.com", true],
  ["first.last+tag@mail.example.org", true],
  ["o'brien@example.co", true],
  ["john@", false],
  // Browsers accept these; the server doesn't.
  ["john@localhost", false],
  ["first..last@example.com", false],
  [".john@example.com", false],
  [" john@example.com", false],
])("reads %j as an email: %s", (email, valid) => {
  expect(isEmail(email)).toBe(valid);
});

it.each([
  ["https://github.com/johndoe", true],
  ["http://example.com/path?q=1", true],
  ["HTTPS://EXAMPLE.COM", true],
  // The server trims a link before checking it.
  [" https://example.com ", true],
  ["github.com/johndoe", false],
  ["https:/example.com", false],
  ["https://", false],
  ["ftp://example.com", false],
  ["javascript://example.com", false],
])("reads %j as a web link: %s", (url, valid) => {
  expect(isWebUrl(url)).toBe(valid);
});

it.each([
  ["(410) 555-0100", true],
  ["410.555.0100", true],
  ["+1 410-555-0100", true],
  ["+44 20 7946 0958", true],
  ["4105550100", true],
  ["6462", false],
  ["555-0100", false],
  ["410-555-0100 ext. 2", false],
  ["410-CALL-NOW", false],
  ["1 + 410 555 0100", false],
  ["+1 410 555 0100 0000 0000", false],
])("reads %j as a phone number: %s", (phone, valid) => {
  expect(isPhone(phone)).toBe(valid);
});

it.each([
  ["6462805433", "(646) 280-5433"],
  ["(646)2805433", "(646) 280-5433"],
  ["646.280.5433", "(646) 280-5433"],
  ["1-646-280-5433", "(646) 280-5433"],
  ["+1 646 280 5433", "(646) 280-5433"],
  ["(646) 280-5433", "(646) 280-5433"],
  // Not a US number, or not a number yet: as typed.
  ["+44 20 7946 0958", "+44 20 7946 0958"],
  ["+6462805433", "+6462805433"],
  ["646280543", "646280543"],
  ["646-CALL-NOW", "646-CALL-NOW"],
  ["", ""],
])("writes %j as %j", (phone, written) => {
  expect(formatPhone(phone)).toBe(written);
});

it("lists the fields to fix before saving, and allows them empty", () => {
  const contact = {
    ...emptyResume.document.contact,
    email: "john@",
    phone: "6462",
    links: [
      { id: "github", label: "GitHub", url: "github.com/johndoe" },
      { id: "site", label: "Site", url: "https://example.com" },
      { id: "blank", label: "", url: "" },
    ],
  };
  const project = (id: string, url: string) => ({
    id,
    name: "",
    context: "",
    startMonth: null,
    endMonth: null,
    ongoing: false,
    technologies: [],
    url,
    bullets: [],
  });
  const projects = [project("tracker", "tracker.example.com"), project("rooms", ""), project("site", "https://x.io")];
  expect(resumeErrors({ ...emptyResume.document, contact, projects })).toEqual({
    email: "Enter an email like name@example.com.",
    phone: "Enter a phone number like (410) 555-0100.",
    github: "Enter a full link, starting with https://.",
    tracker: "Enter a full link, starting with https://.",
  });
  expect(resumeErrors(emptyResume.document)).toEqual({});
});
