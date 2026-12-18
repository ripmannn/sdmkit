export type PdfPagePreset = "a4" | "f4" | "letter" | "fit";
export type PdfOrientation = "auto" | "portrait" | "landscape";
export type PdfMarginPreset = "none" | "small" | "medium";

// PDF points (72 pt = 1 inch, 1 mm = 2.83465 pt)
export const PAGE_DIMENSIONS_PT: Record<
  Exclude<PdfPagePreset, "fit">,
  { width: number; height: number; label: string }
> = {
  a4: { width: 595.28, height: 841.89, label: "A4 (210 × 297 mm)" },
  f4: { width: 609.45, height: 935.43, label: "F4 / Folio (215 × 330 mm)" },
  letter: { width: 612, height: 792, label: "Letter (216 × 279 mm)" },
};

export const MARGIN_PT: Record<PdfMarginPreset, number> = {
  none: 0,
  small: 28.35, // 10 mm
  medium: 56.69, // 20 mm
};

export interface ImagePlacement {
  pageWidth: number;
  pageHeight: number;
  x: number;
  y: number;
  drawWidth: number;
  drawHeight: number;
}

/**
 * Computes exact centered page size and image draw rectangle (in PDF points)
 * without cropping or stretching.
 */
export function computeImagePdfLayout(
  imgWidth: number,
  imgHeight: number,
  preset: PdfPagePreset,
  orientation: PdfOrientation,
  marginPreset: PdfMarginPreset
): ImagePlacement {
  const safeW = Math.max(1, imgWidth);
  const safeH = Math.max(1, imgHeight);
  const margin = MARGIN_PT[marginPreset];

  if (preset === "fit") {
    const pageWidth = safeW + margin * 2;
    const pageHeight = safeH + margin * 2;
    return {
      pageWidth,
      pageHeight,
      x: margin,
      y: margin,
      drawWidth: safeW,
      drawHeight: safeH,
    };
  }

  const base = PAGE_DIMENSIONS_PT[preset];
  const useLandscape =
    orientation === "landscape" ||
    (orientation === "auto" && safeW > safeH);

  const pageWidth = useLandscape ? base.height : base.width;
  const pageHeight = useLandscape ? base.width : base.height;

  const availW = Math.max(10, pageWidth - margin * 2);
  const availH = Math.max(10, pageHeight - margin * 2);
  const scale = Math.min(availW / safeW, availH / safeH);

  const drawWidth = safeW * scale;
  const drawHeight = safeH * scale;
  const x = (pageWidth - drawWidth) / 2;
  const y = (pageHeight - drawHeight) / 2;

  return { pageWidth, pageHeight, x, y, drawWidth, drawHeight };
}
