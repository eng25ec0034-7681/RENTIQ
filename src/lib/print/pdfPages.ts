import { PDFDocument } from "pdf-lib";

/**
 * Counts the pages in a PDF file entirely in the browser.
 * Returns null when the file cannot be read (corrupt, encrypted, not a PDF).
 */
export async function countPdfPages(file: File): Promise<number | null> {
  if (!file) return null;

  const isPdf =
    file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!isPdf) return null;

  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const doc = await PDFDocument.load(bytes, {
      ignoreEncryption: true,
      updateMetadata: false,
    });
    const count = doc.getPageCount();
    return count > 0 ? count : null;
  } catch {
    return null;
  }
}

/**
 * Price-relevant page count: double-sided printing halves the sheet count
 * but the per-side rate applies to pages, so pages are what we charge for.
 */
export function sheetCount(pages: number, doubleSided: boolean): number {
  return doubleSided ? Math.ceil(pages / 2) : pages;
}
