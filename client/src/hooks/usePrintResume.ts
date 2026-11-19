/**
 * Opens the browser's print window for the resume. The page title is the PDF's suggested file name
 * ("Alex Rivera Resume") while the window is open.
 */
export function usePrintResume(fullName: string | undefined) {
  return function print() {
    const title = document.title;
    document.title = [fullName?.trim(), "Resume"].filter(Boolean).join(" ");
    window.addEventListener("afterprint", () => (document.title = title), { once: true });
    window.print();
  };
}
