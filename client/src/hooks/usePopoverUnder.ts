import { useEffect, useRef, type ToggleEvent } from "react";

/**
 * Opens a native popover under the element in `anchorRef`, lined up with its right or left edge; pass
 * `onBeforeToggle` to the popover. It's placed against the window, so it follows its button while the page scrolls
 * or the window resizes.
 */
export function usePopoverUnder<T extends HTMLElement>(align: "right" | "left" = "right") {
  const anchorRef = useRef<T>(null);
  const stopFollowing = useRef<() => void>(undefined);
  useEffect(() => () => stopFollowing.current?.(), []);

  function onBeforeToggle(event: ToggleEvent<HTMLElement>) {
    stopFollowing.current?.();
    stopFollowing.current = undefined;
    const anchor = anchorRef.current;
    if (event.newState !== "open" || !anchor) return;
    const popover = event.currentTarget;
    const place = () => {
      const { bottom, left, right } = anchor.getBoundingClientRect();
      const clientWidth = document.documentElement.clientWidth;
      popover.style.top = `${bottom + 8}px`;
      if (align === "left") {
        // Its CSS width, readable while it's still hidden, so it moves left rather than run off the window.
        const width = parseFloat(getComputedStyle(popover).width) || 0;
        popover.style.left = `${Math.max(8, Math.min(left, clientWidth - width - 8))}px`;
      } else popover.style.right = `${clientWidth - right}px`;
    };
    place();
    // Capture catches scrolls anywhere on the page, not only the window's.
    window.addEventListener("scroll", place, { capture: true, passive: true });
    window.addEventListener("resize", place);
    stopFollowing.current = () => {
      window.removeEventListener("scroll", place, { capture: true });
      window.removeEventListener("resize", place);
    };
  }

  return { anchorRef, onBeforeToggle };
}
