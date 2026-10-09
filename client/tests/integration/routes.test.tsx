import { screen } from "@testing-library/react";
import { expect, it } from "vitest";
import App from "../../src/App";
import { renderWithProviders } from "../render";

const headline = { name: /You’ve done more than you think/ };

it("shows the landing page at /", () => {
  renderWithProviders(<App />, { session: null });
  expect(screen.getByRole("heading", headline)).toBeInTheDocument();
});

it("shows the workspace at /workspace", async () => {
  renderWithProviders(<App />, { route: "/workspace" });
  expect(await screen.findByRole("heading", { name: /Let’s build your next chapter/ })).toBeInTheDocument();
});

it("shows a not-found page for an unknown path, with a way home", async () => {
  const { user } = renderWithProviders(<App />, { route: "/nowhere", session: null });
  expect(screen.getByRole("heading", { name: "Page not found" })).toBeInTheDocument();
  await user.click(screen.getByRole("link", { name: "Go to the home page" }));
  expect(screen.getByRole("heading", headline)).toBeInTheDocument();
});
