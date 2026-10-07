import { screen } from "@testing-library/react";
import { expect, it } from "vitest";
import App from "../../src/App";
import { renderWithProviders } from "../render";

it("shows the landing page at /", () => {
  renderWithProviders(<App />);
  expect(screen.getByRole("heading", { name: "You've done more than you think." })).toBeInTheDocument();
});

it("shows the workspace at /workspace", () => {
  renderWithProviders(<App />, { route: "/workspace" });
  expect(screen.getByRole("heading", { name: "Workspace" })).toBeInTheDocument();
});

it("shows a not-found page for an unknown path, with a way home", async () => {
  const { user } = renderWithProviders(<App />, { route: "/nowhere" });
  expect(screen.getByRole("heading", { name: "Page not found" })).toBeInTheDocument();
  await user.click(screen.getByRole("link", { name: "Go to the home page" }));
  expect(screen.getByRole("heading", { name: "You've done more than you think." })).toBeInTheDocument();
});
