// Collapses runs of whitespace, as the AI's text is saved.
export const clean = (text: string) => text.replace(/\s+/g, " ").trim();

// Text is compared ignoring case, spacing, curly quotes, and full-width characters.
export const normalize = (text: string) =>
  text
    .normalize("NFKC")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

// Whether the phrase appears as whole words, so "R" isn't found inside "for" and "d barcode s" isn't a quote.
// Both arguments should already be normalized.
export const namedIn = (text: string, phrase: string) =>
  new RegExp(`(^|[^\\p{L}\\p{N}])${phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}\\p{N}])`, "u").test(text);
