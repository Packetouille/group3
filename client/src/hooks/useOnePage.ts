import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import type { ResumeDocument } from "../store/api/resumeApi";
import type { Template } from "./useResumePreview";

// Body text sizes in pt, largest first; the template's other sizes scale with it.
export const bodySizes = [10.5, 10.25, 10, 9.75, 9.5, 9.25, 9];
// A US Letter page in CSS px (96 per inch), and the 10 inches inside its half-inch margins.
export const page = { width: 816, height: 1056, content: 960 };

/** The `--pt` a resume sheet sizes from: 1pt at the largest body size. */
export const ptFor = (size: number) => `calc(${size}pt / ${bodySizes[0]})`;

const pixels = (value: string) => parseFloat(value) || 0;

function scrollParent(element: HTMLElement) {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(parent).overflowY)) return parent;
  }
  return null;
}

/**
 * Fits a resume on one page: steps its type down until it fits or reaches the smallest size, and scales
 * the true-size page to fit the frame it's shown in.
 */
export function useOnePage(resume: ResumeDocument | null | undefined, template: Template) {
  const frameRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLElement>(null);
  const [fit, setFit] = useState({ size: bodySizes[0], fits: true, height: page.height });
  const [scale, setScale] = useState(1);
  const [fontsReady, setFontsReady] = useState(false);

  // A font that loads late changes the height.
  useEffect(() => {
    if (!("fonts" in document)) return;
    let live = true;
    void document.fonts.ready.then(() => live && setFontsReady(true));
    return () => {
      live = false;
    };
  }, []);

  const measure = useEffectEvent(() => {
    const sheet = sheetRef.current;
    const frame = frameRef.current;
    // A hidden page measures as empty: the dialog is closed, or printing has hidden it.
    if (!sheet || !frame || !sheet.checkVisibility()) return;

    let size = bodySizes[0];
    for (size of bodySizes) {
      sheet.style.setProperty("--pt", ptFor(size));
      if (sheet.scrollHeight <= page.content) break;
    }
    const fits = sheet.scrollHeight <= page.content;
    const height = fits ? page.height : sheet.scrollHeight + page.height - page.content;
    setFit((last) =>
      last.size === size && last.fits === fits && last.height === height ? last : { size, fits, height }
    );

    const style = getComputedStyle(frame);
    const width = frame.clientWidth - pixels(style.paddingLeft) - pixels(style.paddingRight);
    if (width <= 0) return;
    const scroller = scrollParent(frame);
    const room = scroller ? scroller.clientHeight - pixels(style.paddingTop) - pixels(style.paddingBottom) : 0;
    setScale(Math.min(1, width / page.width, room > 0 ? room / page.height : 1));
  });

  // Before paint, so the page doesn't visibly shrink.
  useLayoutEffect(() => measure(), [resume, template, fontsReady]);

  // Opening the dialog or resizing the window changes the room for the page.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => measure());
    observer.observe(frame);
    const scroller = scrollParent(frame);
    if (scroller) observer.observe(scroller);
    return () => observer.disconnect();
  }, []);

  return { frameRef, sheetRef, ...fit, scale };
}
