import { act, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { usePopoverUnder } from "../../src/hooks/usePopoverUnder";

function Menu({ align }: { align?: "right" | "left" }) {
  const { anchorRef, onBeforeToggle } = usePopoverUnder<HTMLButtonElement>(align);
  return (
    <>
      <button ref={anchorRef}>Open</button>
      <div data-testid="menu" popover="auto" onBeforeToggle={onBeforeToggle} />
    </>
  );
}

// jsdom can't open popovers, so this sends the event a browser would.
function toggle(newState: "open" | "closed") {
  const event = Object.assign(new Event("beforetoggle"), {
    newState,
    oldState: newState === "open" ? "closed" : "open",
  });
  act(() => {
    screen.getByTestId("menu").dispatchEvent(event);
  });
}

function renderMenu(align?: "right" | "left") {
  const result = render(<Menu align={align} />);
  vi.spyOn(screen.getByRole("button"), "getBoundingClientRect").mockReturnValue({
    bottom: 64,
    left: 140,
    right: 1200,
  } as DOMRect);
  vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(1280);
  const hidePopover = vi.fn();
  screen.getByTestId("menu").hidePopover = hidePopover;
  return { ...result, hidePopover };
}

const resize = () => window.dispatchEvent(new Event("resize"));

it("opens 8 pixels under its button, lined up with its right edge", () => {
  renderMenu();
  toggle("open");
  expect(screen.getByTestId("menu")).toHaveStyle({ top: "72px", right: "80px" });
});

it("moves a left-aligned popover left rather than run off the window", () => {
  render(<Menu align="left" />);
  vi.spyOn(screen.getByRole("button"), "getBoundingClientRect").mockReturnValue({ bottom: 64, left: 1100 } as DOMRect);
  vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(1280);
  screen.getByTestId("menu").style.width = "300px";
  toggle("open");
  expect(screen.getByTestId("menu")).toHaveStyle({ left: "972px" });
});

it("can line up with its button's left edge instead", () => {
  renderMenu("left");
  toggle("open");
  expect(screen.getByTestId("menu")).toHaveStyle({ top: "72px", left: "140px" });
  expect(screen.getByTestId("menu").style.right).toBe("");
});

it("closes on a resize, and stops listening once closed", () => {
  const { hidePopover } = renderMenu();
  toggle("open");
  resize();
  expect(hidePopover).toHaveBeenCalledTimes(1);

  toggle("closed");
  for (let i = 0; i < 3; i++) {
    toggle("open");
    toggle("closed");
  }
  resize();
  expect(hidePopover).toHaveBeenCalledTimes(1);
});

it("stops listening when it's removed while open", () => {
  const { hidePopover, unmount } = renderMenu();
  toggle("open");
  unmount();
  resize();
  expect(hidePopover).not.toHaveBeenCalled();
});
