import { useEffect, useRef, type ToggleEvent } from "react";

/**
 * Opens a native popover under the element in `anchorRef`; pass `onBeforeToggle` to the popover.
 * A popover is placed against the window, so a resize closes it.
 */
export function usePopoverUnder<T extends HTMLElement>() {
  const anchorRef = useRef<T>(null);
  const stopClosingOnResize = useRef<() => void>(undefined);
  useEffect(() => () => stopClosingOnResize.current?.(), []);

  function onBeforeToggle(event: ToggleEvent<HTMLElement>) {
    stopClosingOnResize.current?.();
    if (event.newState !== "open" || !anchorRef.current) return;
    const popover = event.currentTarget;
    const { bottom, right } = anchorRef.current.getBoundingClientRect();
    popover.style.top = `${bottom + 8}px`;
    popover.style.right = `${document.documentElement.clientWidth - right}px`;
    const close = () => popover.hidePopover();
    window.addEventListener("resize", close);
    stopClosingOnResize.current = () => window.removeEventListener("resize", close);
  }

  return { anchorRef, onBeforeToggle };
}
