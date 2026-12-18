"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";
import {
  type DetectedTextBlock,
  type RawTextSpan,
  mergeTextSpans,
} from "./pdfTextMerge";

let pdfjsPromise: Promise<typeof import("pdfjs-dist")> | null = null;

export async function getPdfJs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import("pdfjs-dist").then((mod) => {
      // Worker is served from /public so rendering stays 100% local with zero external CDN calls.
      mod.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
      return mod;
    });
  }
  return pdfjsPromise;
}

export async function loadPdfDocument(bytes: ArrayBuffer | Uint8Array): Promise<PDFDocumentProxy> {
  const pdfjs = await getPdfJs();
  const data = bytes instanceof Uint8Array ? bytes.slice() : new Uint8Array(bytes.slice(0));
  const loadingTask = pdfjs.getDocument({ data });
  return loadingTask.promise;
}

export async function renderPdfPageToDataUrl(
  pdfDoc: PDFDocumentProxy,
  pageNumber: number,
  options?: {
    scale?: number;
    maxWidth?: number;
    mimeType?: "image/jpeg" | "image/png";
    quality?: number;
  }
): Promise<{ dataUrl: string; width: number; height: number; originalWidth: number; originalHeight: number }> {
  const page = await pdfDoc.getPage(pageNumber);
  const baseViewport = page.getViewport({ scale: 1 });
  let scale = options?.scale ?? 0.6;
  if (options?.maxWidth && baseViewport.width > 0) {
    scale = Math.min(scale, options.maxWidth / baseViewport.width);
  }
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D tidak tersedia di browser ini.");
  }

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({
    canvasContext: ctx,
    viewport,
  }).promise;

  const mimeType = options?.mimeType ?? "image/jpeg";
  const quality = options?.quality ?? 0.82;
  const dataUrl = canvas.toDataURL(mimeType, quality);

  // Release canvas backing memory promptly on mobile browsers.
  canvas.width = 0;
  canvas.height = 0;

  return {
    dataUrl,
    width: Math.floor(viewport.width),
    height: Math.floor(viewport.height),
    originalWidth: baseViewport.width,
    originalHeight: baseViewport.height,
  };
}

export async function extractPdfPageTextBlocks(
  pdfDoc: PDFDocumentProxy,
  pageNumber: number
): Promise<DetectedTextBlock[]> {
  const pdfjs = await getPdfJs();
  const page = await pdfDoc.getPage(pageNumber);
  const viewport = page.getViewport({ scale: 1 });
  const textContent = await page.getTextContent();

  const spans: RawTextSpan[] = [];

  for (const item of textContent.items) {
    if (!("str" in item) || !item.str || !item.str.trim()) continue;
    const tx = pdfjs.Util.transform(viewport.transform, item.transform);
    const fontHeight = Math.hypot(tx[2], tx[3]) || Math.hypot(tx[0], tx[1]) || item.height || 12;
    const x = tx[4];
    const baselineY = tx[5];
    const width = item.width > 0 ? item.width : item.str.length * fontHeight * 0.52;
    const topY = baselineY - fontHeight * 0.86;
    const height = fontHeight * 1.18;

    spans.push({
      str: item.str,
      nx: x / viewport.width,
      ny: topY / viewport.height,
      nw: width / viewport.width,
      nh: height / viewport.height,
      fontSizePt: fontHeight,
    });
  }

  return mergeTextSpans(spans, `p${pageNumber}`);
}
