import type { MouseEvent } from "react";
import { flushSync } from "react-dom";

/**
 * For Move up and Move down: runs the move, then puts focus back on the button. Chrome drops focus when the focused
 * button's row moves, or when the button turns disabled at the end of the list; then its neighbour gets focus.
 */
export function useKeepFocus() {
  return (event: MouseEvent<HTMLButtonElement>, move: () => void) => {
    const button = event.currentTarget;
    flushSync(move);
    const target = button.disabled
      ? [...(button.parentElement?.querySelectorAll("button") ?? [])].find((other) => !other.disabled)
      : button;
    target?.focus();
  };
}
