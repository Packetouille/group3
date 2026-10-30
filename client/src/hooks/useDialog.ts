import { useRef } from "react";

/** A ref for a Dialog, and a function that opens it as a modal. */
export function useDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  function open() {
    ref.current?.showModal();
    // Focus starts at the top of the dialog rather than ringing its close button.
    ref.current?.focus();
  }
  return { ref, open };
}
