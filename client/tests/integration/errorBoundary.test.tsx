import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { ErrorBoundary } from "../../src/components/layout/ErrorBoundary";

function Broken(): never {
  throw new Error("Render failed");
}

it("shows a way to recover instead of a blank screen when a page crashes", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {}); // React reports the caught error
  const reload = vi.fn();
  vi.stubGlobal("location", { ...window.location, reload });

  render(
    <ErrorBoundary>
      <Broken />
    </ErrorBoundary>
  );
  expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Reload" }));
  expect(reload).toHaveBeenCalled();
  expect(screen.getByRole("link", { name: "Go to the home page" })).toHaveAttribute("href", "/");
});
