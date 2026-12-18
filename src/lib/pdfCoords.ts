export type PageRotation = 0 | 90 | 180 | 270;

export type PdfFontFamily = "helvetica" | "times" | "courier";

export type PdfStandardFontKey =
  | "Helvetica"
  | "HelveticaBold"
  | "HelveticaOblique"
  | "HelveticaBoldOblique"
  | "TimesRoman"
  | "TimesRomanBold"
  | "TimesRomanItalic"
  | "TimesRomanBoldItalic"
  | "Courier"
  | "CourierBold"
  | "CourierOblique"
  | "CourierBoldOblique";

export const PDF_FONT_OPTIONS: {
  id: PdfFontFamily;
  label: string;
  cssFamily: string;
}[] = [
  {
    id: "helvetica",
    label: "Helvetica (Sans-serif)",
    cssFamily: "Helvetica, Arial, sans-serif",
  },
  {
    id: "times",
    label: "Times Roman (Serif)",
    cssFamily: "'Times New Roman', Times, serif",
  },
  {
    id: "courier",
    label: "Courier (Monospace)",
    cssFamily: "'Courier New', Courier, monospace",
  },
];

export function getCssFontFamily(family: PdfFontFamily): string {
  return (
    PDF_FONT_OPTIONS.find((item) => item.id === family)?.cssFamily ??
    "Helvetica, Arial, sans-serif"
  );
}

export function resolveStandardFontKey(
  family: PdfFontFamily,
  bold: boolean,
  italic: boolean
): PdfStandardFontKey {
  if (family === "times") {
    if (bold && italic) return "TimesRomanBoldItalic";
    if (bold) return "TimesRomanBold";
    if (italic) return "TimesRomanItalic";
    return "TimesRoman";
  }
  if (family === "courier") {
    if (bold && italic) return "CourierBoldOblique";
    if (bold) return "CourierBold";
    if (italic) return "CourierOblique";
    return "Courier";
  }
  if (bold && italic) return "HelveticaBoldOblique";
  if (bold) return "HelveticaBold";
  if (italic) return "HelveticaOblique";
  return "Helvetica";
}

export function normalizeRotation(deg: number): PageRotation {
  const mod = ((Math.round(deg) % 360) + 360) % 360;
  if (mod === 90 || mod === 180 || mod === 270) return mod;
  return 0;
}

/**
 * Maps normalized visual coordinates (nx, ny in 0..1, top-left origin)
 * to raw PDF page coordinates (bottom-left origin) for a page rotated clockwise by `rotation`.
 */
export function visualToPdfPoint(
  nx: number,
  ny: number,
  pageWidth: number,
  pageHeight: number,
  rotation: PageRotation
): { x: number; y: number } {
  switch (rotation) {
    case 90:
      return { x: ny * pageWidth, y: nx * pageHeight };
    case 180:
      return { x: (1 - nx) * pageWidth, y: ny * pageHeight };
    case 270:
      return { x: (1 - ny) * pageWidth, y: (1 - nx) * pageHeight };
    case 0:
    default:
      return { x: nx * pageWidth, y: (1 - ny) * pageHeight };
  }
}

export function getVisualDimensions(
  pageWidth: number,
  pageHeight: number,
  rotation: PageRotation
): { visualWidth: number; visualHeight: number } {
  if (rotation === 90 || rotation === 270) {
    return { visualWidth: pageHeight, visualHeight: pageWidth };
  }
  return { visualWidth: pageWidth, visualHeight: pageHeight };
}

export function hexToRgbUnit(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace("#", "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  const parsed = Number.parseInt(full, 16);
  if (Number.isNaN(parsed)) return { r: 0.06, g: 0.09, b: 0.16 };
  return {
    r: ((parsed >> 16) & 255) / 255,
    g: ((parsed >> 8) & 255) / 255,
    b: (parsed & 255) / 255,
  };
}
