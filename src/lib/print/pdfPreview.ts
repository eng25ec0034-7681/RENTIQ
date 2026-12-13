import { PDFDocument } from "pdf-lib";

/**
 * Renders the first page of a PDF as a thumbnail data URL.
 * Since pdf-lib doesn't support rendering, this creates a simple
 * placeholder showing file info. For actual rendering, pdf.js would be needed.
 */
export async function renderPdfFirstPageThumbnail(
  file: File,
  maxWidth: number = 300
): Promise<string | null> {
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

    const pageCount = doc.getPageCount();
    if (pageCount === 0) return null;

    const firstPage = doc.getPage(0);
    const { width: pageW, height: pageH } = firstPage.getSize();
    const rawRatio = pageW > 0 && pageH > 0 ? pageH / pageW : 1.414;
    const ratio = Math.min(1.8, Math.max(0.6, rawRatio));

    // Create a canvas preview reflecting Page 1 dimensions
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    canvas.width = maxWidth;
    canvas.height = Math.round(maxWidth * ratio);

    // White background
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Border
    ctx.strokeStyle = "#e5e7eb";
    ctx.lineWidth = 2;
    ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);

    // PDF icon representation
    ctx.fillStyle = "#ef4444";
    ctx.font = "bold 48px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("PDF", canvas.width / 2, canvas.height / 2 - 30);

    // File info
    ctx.fillStyle = "#374151";
    ctx.font = "bold 14px sans-serif";
    const displayName = file.name.length > 25 
      ? file.name.substring(0, 22) + "..." 
      : file.name;
    ctx.fillText(displayName, canvas.width / 2, canvas.height / 2 + 10);

    ctx.fillStyle = "#6b7280";
    ctx.font = "12px sans-serif";
    ctx.fillText(`${pageCount} page${pageCount !== 1 ? "s" : ""}`, canvas.width / 2, canvas.height / 2 + 30);

    ctx.font = "11px sans-serif";
    ctx.fillStyle = "#9ca3af";
    const sizeMB = (file.size / (1024 * 1024)).toFixed(2);
    ctx.fillText(`${sizeMB} MB`, canvas.width / 2, canvas.height / 2 + 50);

    return canvas.toDataURL("image/png");
  } catch {
    return null;
  }
}
