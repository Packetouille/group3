import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, expect, vi } from "vitest";
import { server } from "./server";

vi.mock("../src/lib/supabase", () => import("./supabase"));

// jsdom has none of these; tests check the calls, and a real browser checks what they do.
Element.prototype.scrollIntoView = vi.fn();
HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
  this.setAttribute("open", "");
});
HTMLElement.prototype.hidePopover = vi.fn();
// No layout either, so everything counts as shown.
Element.prototype.checkVisibility = () => true;

// A request no test answered never reaches a real server, and fails the test that made it,
// even if the code under test swallows the error.
const unhandled: string[] = [];
server.events.on("request:unhandled", ({ request }) => {
  unhandled.push(`${request.method} ${request.url}`);
});

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => {
  server.resetHandlers();
  cleanup();
  expect(unhandled.splice(0), "requests no test answered").toEqual([]);
});
afterAll(() => server.close());
