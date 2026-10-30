import { useEffect, useRef, type ToggleEvent } from "react";

/**
 * Opens a native popover under the element in `anchorRef`, lined up with its right or left edge; pass
 * `onBeforeToggle` to the popover. A popover is placed against the window, so a resize closes it.
 */
export function usePopoverUnder<T extends HTMLElement>(align: "right" | "left" = "right") {
  const anchorRef = useRef<T>(null);
  const stopClosingOnResize = useRef<() => void>(undefined);
  useEffect(() => () => stopClosingOnResize.current?.(), []);

  function onBeforeToggle(event: ToggleEvent<HTMLElement>) {
    stopClosingOnResize.current?.();
    if (event.newState !== "open" || !anchorRef.current) return;
    const popover = event.currentTarget;
    const { bottom, left, right } = anchorRef.current.getBoundingClientRect();
    popover.style.top = `${bottom + 8}px`;
    const clientWidth = document.documentElement.clientWidth;
    if (align === "left") {
      // Its CSS width, readable while it's still hidden, so it moves left rather than run off the window.
      const width = parseFloat(getComputedStyle(popover).width) || 0;
      popover.style.left = `${Math.max(8, Math.min(left, clientWidth - width - 8))}px`;
    } else popover.style.right = `${clientWidth - right}px`;
    const close = () => popover.hidePopover();
    window.addEventListener("resize", close);
    stopClosingOnResize.current = () => window.removeEventListener("resize", close);
  }

  return { anchorRef, onBeforeToggle };
}
