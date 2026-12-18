import assert from "node:assert/strict";
import test from "node:test";
import { parsePageRanges, formatPagesToRange } from "../src/lib/pageRanges.ts";
import {
  visualToPdfPoint,
  normalizeRotation,
  hexToRgbUnit,
  resolveStandardFontKey,
} from "../src/lib/pdfCoords.ts";
import { calcSavingsPercent, sanitizeBaseName } from "../src/lib/format.ts";
import { mergeTextSpans } from "../src/lib/pdfTextMerge.ts";
import { computeImagePdfLayout } from "../src/lib/pageSizes.ts";

function relativeLuminance(hex) {
  const { r, g, b } = hexToRgbUnit(hex);
  const lin = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastRatio(hexA, hexB) {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const [light, dark] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (light + 0.05) / (dark + 0.05);
}

test("parsePageRanges parses single pages, ranges, and deduplicates", () => {
  const res = parsePageRanges("1-3, 5, 8-10, 2", 10);
  assert.equal(res.error, null);
  assert.deepEqual(res.pages, [1, 2, 3, 5, 8, 9, 10]);
  assert.deepEqual(res.groups, [[1, 2, 3], [5], [8, 9, 10], [2]]);
});

test("parsePageRanges rejects out-of-bounds, inverted, and malformed input", () => {
  assert.ok(parsePageRanges("1-12", 10).error);
  assert.ok(parsePageRanges("5-2", 10).error);
  assert.ok(parsePageRanges("abc", 10).error);
  assert.ok(parsePageRanges("", 10).error);
});

test("formatPagesToRange compacts consecutive numbers", () => {
  assert.equal(formatPagesToRange([1, 2, 3, 5, 8, 9, 10]), "1-3, 5, 8-10");
  assert.equal(formatPagesToRange([]), "");
});

test("visualToPdfPoint maps corners accurately across all 4 rotations", () => {
  const W = 600;
  const H = 800;

  assert.deepEqual(visualToPdfPoint(0, 0, W, H, 0), { x: 0, y: 800 });
  assert.deepEqual(visualToPdfPoint(1, 1, W, H, 0), { x: 600, y: 0 });

  assert.deepEqual(visualToPdfPoint(0, 0, W, H, 90), { x: 0, y: 0 });
  assert.deepEqual(visualToPdfPoint(1, 0, W, H, 90), { x: 0, y: 800 });
  assert.deepEqual(visualToPdfPoint(0, 1, W, H, 90), { x: 600, y: 0 });

  assert.deepEqual(visualToPdfPoint(0, 0, W, H, 180), { x: 600, y: 0 });
  assert.deepEqual(visualToPdfPoint(1, 1, W, H, 180), { x: 0, y: 800 });

  assert.deepEqual(visualToPdfPoint(0, 0, W, H, 270), { x: 600, y: 800 });
  assert.deepEqual(visualToPdfPoint(1, 1, W, H, 270), { x: 0, y: 0 });

  assert.equal(normalizeRotation(-90), 270);
  assert.equal(normalizeRotation(450), 90);
});

test("format helpers calculate savings and sanitize filenames", () => {
  assert.equal(calcSavingsPercent(1000, 350), 65);
  assert.equal(calcSavingsPercent(0, 100), 0);
  assert.equal(sanitizeBaseName("Kontrak Kerja (Final).pdf"), "Kontrak-Kerja-Final");
});

test("mergeTextSpans merges adjacent same-line spans and keeps columns separate", () => {
  const blocks = mergeTextSpans(
    [
      { str: "Invoice", nx: 0.1, ny: 0.2, nw: 0.1, nh: 0.025, fontSizePt: 12 },
      { str: "#2026", nx: 0.21, ny: 0.2, nw: 0.08, nh: 0.025, fontSizePt: 12 },
      { str: "Rp 500.000", nx: 0.72, ny: 0.2, nw: 0.15, nh: 0.025, fontSizePt: 12 },
    ],
    "p1"
  );
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].originalText, "Invoice #2026");
  assert.equal(blocks[1].originalText, "Rp 500.000");
});

test("resolveStandardFontKey maps all font families with bold and italic flags", () => {
  assert.equal(resolveStandardFontKey("helvetica", false, false), "Helvetica");
  assert.equal(resolveStandardFontKey("helvetica", true, false), "HelveticaBold");
  assert.equal(resolveStandardFontKey("helvetica", false, true), "HelveticaOblique");
  assert.equal(resolveStandardFontKey("helvetica", true, true), "HelveticaBoldOblique");
  assert.equal(resolveStandardFontKey("times", true, true), "TimesRomanBoldItalic");
  assert.equal(resolveStandardFontKey("courier", false, true), "CourierOblique");
});

test("computeImagePdfLayout centers images without distortion on A4, F4, and fit", () => {
  const landscapeA4 = computeImagePdfLayout(1600, 900, "a4", "auto", "small");
  assert.ok(landscapeA4.pageWidth > landscapeA4.pageHeight);
  assert.ok(landscapeA4.x >= 28);
  assert.ok(landscapeA4.y >= 28);

  const f4 = computeImagePdfLayout(1000, 1500, "f4", "portrait", "none");
  assert.equal(f4.pageWidth, 609.45);
  assert.equal(f4.pageHeight, 935.43);

  const fit = computeImagePdfLayout(800, 600, "fit", "auto", "none");
  assert.equal(fit.pageWidth, 800);
  assert.equal(fit.pageHeight, 600);
  assert.equal(fit.drawWidth, 800);
  assert.equal(fit.drawHeight, 600);
});

test("all light and dark mode text/surface pairs meet WCAG AA >= 4.5:1", () => {
  const pairs = [
    // Light mode
    ["light body on paper", "#0f172a", "#ffffff"],
    ["light muted on canvas", "#475569", "#f8fafc"],
    ["light primary CTA", "#ffffff", "#1b6f9c"],
    ["light secondary CTA", "#0f172a", "#75b547"],
    ["light accent CTA", "#0f172a", "#e18939"],
    ["light primary soft badge", "#155e85", "#e8f4fa"],
    ["light secondary soft badge", "#2d5e13", "#edf7e6"],
    ["light accent soft badge", "#8c4408", "#fdf3e7"],
    ["light danger alert", "#991b1b", "#fef2f2"],
    // Dark mode
    ["dark body on paper", "#f8fafc", "#111827"],
    ["dark muted on canvas", "#cbd5e1", "#0b1120"],
    ["dark primary CTA", "#0b1120", "#2d95c9"],
    ["dark secondary CTA", "#0b1120", "#75b547"],
    ["dark accent CTA", "#0b1120", "#e18939"],
    ["dark primary soft badge", "#7dd3fc", "#0c2838"],
    ["dark secondary soft badge", "#a3e675", "#14290b"],
    ["dark accent soft badge", "#fdba74", "#2c1808"],
    ["dark danger alert", "#fca5a5", "#2b1215"],
  ];

  for (const [label, fg, bg] of pairs) {
    const ratio = contrastRatio(fg, bg);
    assert.ok(
      ratio >= 4.5,
      `${label} (${fg} on ${bg}) contrast ${ratio.toFixed(2)} is below 4.5:1`
    );
  }
});
