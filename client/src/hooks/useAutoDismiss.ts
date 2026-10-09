import { useEffect, useEffectEvent, useState } from "react";

/**
 * Calls `onDone` after `duration` milliseconds, waiting while the pointer or focus is on the element.
 * Spread the returned handlers on that element.
 */
export function useAutoDismiss(onDone: () => void, duration: number) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  // The latest onDone, without restarting the timer when the caller passes a new function.
  const done = useEffectEvent(onDone);
  const paused = hovered || focused;

  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => done(), duration);
    return () => clearTimeout(timer);
  }, [paused, duration]);

  return {
    onMouseEnter: () => setHovered(true),
    onMouseLeave: () => setHovered(false),
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
  };
}
