"use client";

import {
  PDFDocument,
  type PDFFont,
  StandardFonts,
  degrees,
  rgb,
} from "pdf-lib";
import { useEffect, useMemo, useRef, useState } from "react";
import { Dropzone } from "@/components/Dropzone";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CheckIcon,
  DownloadIcon,
  EditPdfIcon,
  RotateIcon,
  TrashIcon,
} from "@/components/Icons";
import { MobileControlSheet } from "@/components/MobileControlSheet";
import { ProcessingSpinner, ProgressBar } from "@/components/ProgressBar";
import { SignaturePadModal } from "@/components/SignaturePadModal";
import {
  downloadBlob,
  formatBytes,
  hasOversizedFile,
  sanitizeBaseName,
} from "@/lib/format";
import { consumePendingFiles } from "@/lib/handoffStore";
import {
  extractPdfPageTextBlocks,
  loadPdfDocument,
  renderPdfPageToDataUrl,
} from "@/lib/pdfClient";
import {
  PDF_FONT_OPTIONS,
  type PageRotation,
  type PdfFontFamily,
  type PdfStandardFontKey,
  getCssFontFamily,
  getVisualDimensions,
  hexToRgbUnit,
  normalizeRotation,
  resolveStandardFontKey,
  visualToPdfPoint,
} from "@/lib/pdfCoords";
import type { DetectedTextBlock } from "@/lib/pdfTextMerge";

type EditorTool =
  | "edit-text"
  | "select"
  | "text"
  | "pen"
  | "highlight"
  | "rect"
  | "line";

interface PageItem {
  id: string;
  sourcePageIndex: number; // 0-based index in original PDF
  originalNumber: number; // 1-based label
  rotation: PageRotation; // additional clockwise rotation
  baseRotation: PageRotation; // original PDF page rotation
  previewUrl: string;
  width: number; // rendered visual width at 0 added rotation
  height: number; // rendered visual height at 0 added rotation
  originalWidthPt: number;
  originalHeightPt: number;
  textBlocks: DetectedTextBlock[];
}

interface TextPatch {
  blockId: string;
  pageId: string;
  newText: string;
  fontSizePt: number;
  textColor: string;
  coverColor: string;
  fontFamily: PdfFontFamily;
  bold: boolean;
  italic: boolean;
  underline: boolean;
}

interface TextAnnotation {
  id: string;
  kind: "text";
  pageId: string;
  nx: number;
  ny: number;
  text: string;
  fontSize: number;
  color: string;
  fontFamily: PdfFontFamily;
  bold: boolean;
  italic: boolean;
  underline: boolean;
}

interface ImageAnnotation {
  id: string;
  kind: "image";
  pageId: string;
  nx: number;
  ny: number;
  nw: number;
  nh: number;
  dataUrl: string;
  mimeType: "image/png" | "image/jpeg";
}

interface StrokeAnnotation {
  id: string;
  kind: "pen" | "highlight";
  pageId: string;
  points: { nx: number; ny: number }[];
  color: string;
  strokeWidth: number;
}

interface ShapeAnnotation {
  id: string;
  kind: "rect" | "line";
  pageId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  strokeWidth: number;
}

type Annotation =
  | TextAnnotation
  | ImageAnnotation
  | StrokeAnnotation
  | ShapeAnnotation;

const COLOR_SWATCHES = [
  { hex: "#0f172a", label: "Hitam" },
  { hex: "#1b6f9c", label: "Biru" },
  { hex: "#2d5e13", label: "Hijau" },
  { hex: "#c2410c", label: "Oranye" },
  { hex: "#b91c1c", label: "Merah" },
];

const COVER_SWATCHES = [
  { hex: "#ffffff", label: "Putih kertas" },
  { hex: "#f8fafc", label: "Abu muda" },
  { hex: "#fefce8", label: "Krem muda" },
];

const HIGHLIGHT_SWATCHES = [
  { hex: "#facc15", label: "Kuning stabilo" },
  { hex: "#75b547", label: "Hijau stabilo" },
  { hex: "#e18939", label: "Oranye stabilo" },
];

export default function EditPdfPage() {
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<PageItem[]>([]);
  const [activePageId, setActivePageId] = useState<string | null>(null);
  const [annotations, setAnnotations] = useState<Annotation[]>([]);
  const [selectedAnnId, setSelectedAnnId] = useState<string | null>(null);

  const [textPatches, setTextPatches] = useState<Record<string, TextPatch>>({});
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(null);

  const [tool, setTool] = useState<EditorTool>("edit-text");
  const [textDraft, setTextDraft] = useState("Disetujui");
  const [fontSize, setFontSize] = useState(18);
  const [fontFamily, setFontFamily] = useState<PdfFontFamily>("helvetica");
  const [isBold, setIsBold] = useState(false);
  const [isItalic, setIsItalic] = useState(false);
  const [isUnderline, setIsUnderline] = useState(false);
  const [strokeColor, setStrokeColor] = useState("#0f172a");
  const [highlightColor, setHighlightColor] = useState("#facc15");
  const [strokeWidth, setStrokeWidth] = useState(3);

  const [signatureOpen, setSignatureOpen] = useState(false);
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [exportedOnce, setExportedOnce] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const editTextInputRef = useRef<HTMLInputElement | null>(null);
  const [draftStroke, setDraftStroke] = useState<StrokeAnnotation | null>(null);
  const [draftShape, setDraftShape] = useState<ShapeAnnotation | null>(null);
  const dragStateRef = useRef<{
    id: string;
    startNx: number;
    startNy: number;
    origNx: number;
    origNy: number;
  } | null>(null);

  const loadPdf = async (files: File[]) => {
    const selected = files[0];
    if (!selected) return;
    if (
      selected.type !== "application/pdf" &&
      !selected.name.toLowerCase().endsWith(".pdf")
    ) {
      setErrorMessage("File harus berformat PDF (.pdf).");
      return;
    }

    setErrorMessage(null);
    setStatusMessage(null);
    setExportedOnce(false);
    setFile(selected);
    setPages([]);
    setAnnotations([]);
    setTextPatches({});
    setSelectedAnnId(null);
    setSelectedBlockId(null);
    setLoadingPdf(true);
    setProgress(0);

    try {
      const buffer = await selected.arrayBuffer();
      const [pdfJsDoc, pdfLibDoc] = await Promise.all([
        loadPdfDocument(buffer),
        PDFDocument.load(buffer.slice(0)),
      ]);

      const total = pdfJsDoc.numPages;
      const loadedPages: PageItem[] = [];

      for (let i = 1; i <= total; i += 1) {
        setProgressLabel(`Memuat halaman dan teks ${i} dari ${total}…`);
        const [rendered, textBlocks] = await Promise.all([
          renderPdfPageToDataUrl(pdfJsDoc, i, {
            scale: 1.35,
            maxWidth: 1100,
            mimeType: "image/jpeg",
            quality: 0.85,
          }),
          extractPdfPageTextBlocks(pdfJsDoc, i),
        ]);
        const libPage = pdfLibDoc.getPage(i - 1);
        const baseRotation = normalizeRotation(libPage.getRotation().angle);

        loadedPages.push({
          id: `page-${i}-${crypto.randomUUID()}`,
          sourcePageIndex: i - 1,
          originalNumber: i,
          rotation: 0,
          baseRotation,
          previewUrl: rendered.dataUrl,
          width: rendered.width,
          height: rendered.height,
          originalWidthPt: rendered.originalWidth,
          originalHeightPt: rendered.originalHeight,
          textBlocks,
        });
        setProgress(Math.round((i / total) * 100));
        await new Promise((resolve) => window.setTimeout(resolve, 0));
      }

      await pdfJsDoc.destroy();
      setPages(loadedPages);
      setActivePageId(loadedPages[0]?.id ?? null);
    } catch {
      setErrorMessage(
        "Gagal membuka PDF ini. Pastikan file tidak rusak atau terkunci kata sandi."
      );
      setFile(null);
    } finally {
      setLoadingPdf(false);
    }
  };

  useEffect(() => {
    const handedOff = consumePendingFiles("/edit-pdf");
    if (handedOff.length > 0) {
      void loadPdf(handedOff);
    }
  }, []);

  const activePage = useMemo(
    () => pages.find((page) => page.id === activePageId) ?? pages[0] ?? null,
    [pages, activePageId]
  );

  const pageAnnotations = useMemo(
    () =>
      activePage
        ? annotations.filter((ann) => ann.pageId === activePage.id)
        : [],
    [annotations, activePage]
  );

  const selectedAnnotation = useMemo(
    () => annotations.find((ann) => ann.id === selectedAnnId) ?? null,
    [annotations, selectedAnnId]
  );

  const selectedTextBlock = useMemo(() => {
    if (!activePage || !selectedBlockId) return null;
    return (
      activePage.textBlocks.find((block) => block.id === selectedBlockId) ??
      null
    );
  }, [activePage, selectedBlockId]);

  const selectedPatch = selectedTextBlock
    ? textPatches[selectedTextBlock.id] ?? null
    : null;

  const totalPatchedCount = Object.keys(textPatches).length;

  const selectTextBlock = (block: DetectedTextBlock) => {
    if (!activePage) return;
    setSelectedAnnId(null);
    setSelectedBlockId(block.id);
    setTextPatches((prev) => {
      if (prev[block.id]) return prev;
      return {
        ...prev,
        [block.id]: {
          blockId: block.id,
          pageId: activePage.id,
          newText: block.originalText,
          fontSizePt: Math.round(block.fontSizePt),
          textColor: "#0f172a",
          coverColor: "#ffffff",
          fontFamily: "helvetica",
          bold: false,
          italic: false,
          underline: false,
        },
      };
    });
    window.setTimeout(() => editTextInputRef.current?.focus(), 40);
  };

  const updateSelectedPatch = (partial: Partial<TextPatch>) => {
    if (!selectedTextBlock || !activePage) return;
    setTextPatches((prev) => {
      const existing = prev[selectedTextBlock.id] ?? {
        blockId: selectedTextBlock.id,
        pageId: activePage.id,
        newText: selectedTextBlock.originalText,
        fontSizePt: Math.round(selectedTextBlock.fontSizePt),
        textColor: "#0f172a",
        coverColor: "#ffffff",
        fontFamily: "helvetica",
        bold: false,
        italic: false,
        underline: false,
      };
      return {
        ...prev,
        [selectedTextBlock.id]: { ...existing, ...partial },
      };
    });
  };

  const revertSelectedPatch = () => {
    if (!selectedTextBlock) return;
    setTextPatches((prev) => {
      const next = { ...prev };
      delete next[selectedTextBlock.id];
      return next;
    });
    setSelectedBlockId(null);
  };

  const getNormalizedPoint = (
    event: React.PointerEvent<HTMLElement>
  ): { nx: number; ny: number } => {
    const el = stageRef.current;
    if (!el) return { nx: 0.5, ny: 0.5 };
    const rect = el.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    return { nx, ny };
  };

  const isBusy = loadingPdf || exporting;

  const handleStagePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!activePage || isBusy) return;
    const target = event.target as HTMLElement;
    if (target.closest("[data-ann-interactive='true']")) return;

    const pt = getNormalizedPoint(event);
    setStatusMessage(null);

    if (tool === "edit-text" || tool === "select") {
      setSelectedAnnId(null);
      setSelectedBlockId(null);
      return;
    }

    if (tool === "text") {
      const content = textDraft.trim() || "Teks baru";
      const created: TextAnnotation = {
        id: crypto.randomUUID(),
        kind: "text",
        pageId: activePage.id,
        nx: Math.min(0.88, pt.nx),
        ny: Math.min(0.92, pt.ny),
        text: content,
        fontSize,
        color: strokeColor,
        fontFamily,
        bold: isBold,
        italic: isItalic,
        underline: isUnderline,
      };
      setAnnotations((prev) => [...prev, created]);
      setSelectedAnnId(created.id);
      setSelectedBlockId(null);
      setTool("select");
      return;
    }

    if (tool === "pen" || tool === "highlight") {
      event.currentTarget.setPointerCapture(event.pointerId);
      setDraftStroke({
        id: crypto.randomUUID(),
        kind: tool,
        pageId: activePage.id,
        points: [pt],
        color: tool === "highlight" ? highlightColor : strokeColor,
        strokeWidth: tool === "highlight" ? 16 : strokeWidth,
      });
      return;
    }

    if (tool === "rect" || tool === "line") {
      event.currentTarget.setPointerCapture(event.pointerId);
      setDraftShape({
        id: crypto.randomUUID(),
        kind: tool,
        pageId: activePage.id,
        x1: pt.nx,
        y1: pt.ny,
        x2: pt.nx,
        y2: pt.ny,
        color: strokeColor,
        strokeWidth,
      });
    }
  };

  const handleStagePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current) {
      const pt = getNormalizedPoint(event);
      const drag = dragStateRef.current;
      const dx = pt.nx - drag.startNx;
      const dy = pt.ny - drag.startNy;
      setAnnotations((prev) =>
        prev.map((ann) => {
          if (ann.id !== drag.id) return ann;
          if (ann.kind === "text" || ann.kind === "image") {
            return {
              ...ann,
              nx: Math.max(0.01, Math.min(0.92, drag.origNx + dx)),
              ny: Math.max(0.01, Math.min(0.94, drag.origNy + dy)),
            };
          }
          return ann;
        })
      );
      return;
    }

    if (draftStroke) {
      const pt = getNormalizedPoint(event);
      setDraftStroke((prev) =>
        prev ? { ...prev, points: [...prev.points, pt] } : null
      );
      return;
    }

    if (draftShape) {
      const pt = getNormalizedPoint(event);
      setDraftShape((prev) =>
        prev ? { ...prev, x2: pt.nx, y2: pt.ny } : null
      );
    }
  };

  const handleStagePointerUp = () => {
    if (dragStateRef.current) {
      dragStateRef.current = null;
    }

    if (draftStroke) {
      if (draftStroke.points.length > 1) {
        setAnnotations((prev) => [...prev, draftStroke]);
      }
      setDraftStroke(null);
    }

    if (draftShape) {
      const dx = Math.abs(draftShape.x2 - draftShape.x1);
      const dy = Math.abs(draftShape.y2 - draftShape.y1);
      if (dx > 0.008 || dy > 0.008) {
        setAnnotations((prev) => [...prev, draftShape]);
      }
      setDraftShape(null);
    }
  };

  const insertImageDataUrl = (
    dataUrl: string,
    mimeType: "image/png" | "image/jpeg"
  ) => {
    if (!activePage) return;
    const img = new window.Image();
    img.onload = () => {
      const ratio = img.width > 0 ? img.height / img.width : 0.4;
      const nw = 0.28;
      const pageAspect =
        activePage.rotation === 90 || activePage.rotation === 270
          ? activePage.width / activePage.height
          : activePage.height / activePage.width;
      const nh = Math.min(0.4, Math.max(0.06, (nw * ratio) / pageAspect));

      const created: ImageAnnotation = {
        id: crypto.randomUUID(),
        kind: "image",
        pageId: activePage.id,
        nx: 0.35,
        ny: 0.4,
        nw,
        nh,
        dataUrl,
        mimeType,
      };
      setAnnotations((prev) => [...prev, created]);
      setSelectedAnnId(created.id);
      setSelectedBlockId(null);
      setTool("select");
      setStatusMessage(
        "Gambar atau tanda tangan ditambahkan. Geser untuk mengatur posisi."
      );
    };
    img.src = dataUrl;
  };

  const handleUploadImageOverlay = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const imgFile = event.target.files?.[0];
    if (!imgFile) return;
    if (!["image/png", "image/jpeg"].includes(imgFile.type)) {
      setErrorMessage(
        "Gunakan gambar PNG (transparan) atau JPG untuk disisipkan."
      );
      return;
    }
    setErrorMessage(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        insertImageDataUrl(
          reader.result,
          imgFile.type === "image/png" ? "image/png" : "image/jpeg"
        );
      }
    };
    reader.readAsDataURL(imgFile);
    event.target.value = "";
  };

  const rotateActivePage = (delta: 90 | 180) => {
    if (!activePage) return;
    setPages((prev) =>
      prev.map((page) =>
        page.id === activePage.id
          ? { ...page, rotation: normalizeRotation(page.rotation + delta) }
          : page
      )
    );
  };

  const movePage = (index: number, direction: -1 | 1) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= pages.length) return;
    setPages((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(nextIndex, 0, moved);
      return next;
    });
  };

  const deletePage = (pageId: string) => {
    if (pages.length <= 1) return;
    const nextPages = pages.filter((p) => p.id !== pageId);
    setPages(nextPages);
    setAnnotations((prev) => prev.filter((ann) => ann.pageId !== pageId));
    setTextPatches((prev) => {
      const next: Record<string, TextPatch> = {};
      for (const [key, patch] of Object.entries(prev)) {
        if (patch.pageId !== pageId) next[key] = patch;
      }
      return next;
    });
    if (activePageId === pageId) {
      setActivePageId(nextPages[0]?.id ?? null);
      setSelectedBlockId(null);
    }
  };

  const undoLastAnnotation = () => {
    if (!activePage) return;
    setAnnotations((prev) => {
      const lastIndex = [...prev]
        .reverse()
        .findIndex((ann) => ann.pageId === activePage.id);
      if (lastIndex === -1) return prev;
      const removeIdx = prev.length - 1 - lastIndex;
      const removed = prev[removeIdx];
      if (removed?.id === selectedAnnId) setSelectedAnnId(null);
      return prev.filter((_, idx) => idx !== removeIdx);
    });
  };

  const deleteSelectedAnnotation = () => {
    if (!selectedAnnId) return;
    setAnnotations((prev) => prev.filter((ann) => ann.id !== selectedAnnId));
    setSelectedAnnId(null);
  };

  const resetAll = () => {
    setFile(null);
    setPages([]);
    setActivePageId(null);
    setAnnotations([]);
    setTextPatches({});
    setSelectedAnnId(null);
    setSelectedBlockId(null);
    setProgress(0);
    setProgressLabel("");
    setErrorMessage(null);
    setStatusMessage(null);
    setExportedOnce(false);
  };

  const handleExportPdf = async () => {
    if (!file || pages.length === 0 || exporting) return;
    setExporting(true);
    setErrorMessage(null);
    setStatusMessage(null);
    setProgress(0);

    try {
      const bytes = await file.arrayBuffer();
      const srcDoc = await PDFDocument.load(bytes);
      const outDoc = await PDFDocument.create();
      const fontCache = new Map<PdfStandardFontKey, PDFFont>();
      const getEmbeddedFont = async (
        family: PdfFontFamily,
        bold: boolean,
        italic: boolean
      ) => {
        const key = resolveStandardFontKey(family, bold, italic);
        const cached = fontCache.get(key);
        if (cached) return cached;
        const embedded = await outDoc.embedFont(StandardFonts[key]);
        fontCache.set(key, embedded);
        return embedded;
      };

      for (let i = 0; i < pages.length; i += 1) {
        const pageItem = pages[i];
        setProgressLabel(
          `Menerapkan edit pada halaman ${i + 1} dari ${pages.length}…`
        );
        const [copied] = await outDoc.copyPages(srcDoc, [
          pageItem.sourcePageIndex,
        ]);
        const addedPage = outDoc.addPage(copied);
        const totalRotation = normalizeRotation(
          pageItem.baseRotation + pageItem.rotation
        );
        addedPage.setRotation(degrees(totalRotation));

        const { width: rawW, height: rawH } = addedPage.getSize();

        // 1. Apply existing-text replacements in baseRotation coordinates so they rotate with original PDF text.
        const { visualWidth: baseVisW, visualHeight: baseVisH } =
          getVisualDimensions(rawW, rawH, pageItem.baseRotation);

        for (const block of pageItem.textBlocks) {
          const patch = textPatches[block.id];
          if (!patch) continue;
          const unchanged =
            patch.newText === block.originalText &&
            Math.round(patch.fontSizePt) === Math.round(block.fontSizePt) &&
            patch.textColor === "#0f172a" &&
            patch.fontFamily === "helvetica" &&
            !patch.bold &&
            !patch.italic &&
            !patch.underline;
          if (unchanged) continue;

          const padX = 0.003;
          const padY = 0.0025;
          const rectX = Math.max(0, block.nx - padX);
          const rectY = Math.max(0, block.ny - padY);
          const rectW = Math.min(1 - rectX, block.nw + padX * 2);
          const rectH = Math.min(1 - rectY, block.nh + padY * 2);

          const cover = hexToRgbUnit(patch.coverColor);
          const bottomLeft = visualToPdfPoint(
            rectX,
            rectY + rectH,
            rawW,
            rawH,
            pageItem.baseRotation
          );
          addedPage.drawRectangle({
            x: bottomLeft.x,
            y: bottomLeft.y,
            width: rectW * baseVisW,
            height: rectH * baseVisH,
            color: rgb(cover.r, cover.g, cover.b),
            rotate: degrees(pageItem.baseRotation),
          });

          if (patch.newText.trim().length > 0) {
            const ink = hexToRgbUnit(patch.textColor);
            const drawFontSize = Math.max(7, patch.fontSizePt);
            const embeddedFont = await getEmbeddedFont(
              patch.fontFamily,
              patch.bold,
              patch.italic
            );
            const baselineNy = block.ny + (drawFontSize * 0.85) / baseVisH;
            const textPos = visualToPdfPoint(
              block.nx,
              baselineNy,
              rawW,
              rawH,
              pageItem.baseRotation
            );
            addedPage.drawText(patch.newText, {
              x: textPos.x,
              y: textPos.y,
              size: drawFontSize,
              font: embeddedFont,
              color: rgb(ink.r, ink.g, ink.b),
              rotate: degrees(pageItem.baseRotation),
            });

            if (patch.underline) {
              const textWidth = embeddedFont.widthOfTextAtSize(
                patch.newText,
                drawFontSize
              );
              const underlineNy = baselineNy + (drawFontSize * 0.14) / baseVisH;
              const start = visualToPdfPoint(
                block.nx,
                underlineNy,
                rawW,
                rawH,
                pageItem.baseRotation
              );
              const end = visualToPdfPoint(
                block.nx + textWidth / baseVisW,
                underlineNy,
                rawW,
                rawH,
                pageItem.baseRotation
              );
              addedPage.drawLine({
                start,
                end,
                thickness: Math.max(0.8, drawFontSize * 0.065),
                color: rgb(ink.r, ink.g, ink.b),
              });
            }
          }
        }

        // 2. Apply user overlay annotations in current visual (totalRotation) coordinates.
        const { visualWidth, visualHeight } = getVisualDimensions(
          rawW,
          rawH,
          totalRotation
        );

        const anns = annotations.filter((ann) => ann.pageId === pageItem.id);

        for (const ann of anns) {
          if (ann.kind === "text") {
            const { r, g, b } = hexToRgbUnit(ann.color);
            const scaledFontSize = Math.max(8, (ann.fontSize / 760) * visualWidth);
            const embeddedFont = await getEmbeddedFont(
              ann.fontFamily,
              ann.bold,
              ann.italic
            );
            const baselineNy = ann.ny + (scaledFontSize * 0.85) / visualHeight;
            const pos = visualToPdfPoint(
              ann.nx,
              baselineNy,
              rawW,
              rawH,
              totalRotation
            );
            addedPage.drawText(ann.text, {
              x: pos.x,
              y: pos.y,
              size: scaledFontSize,
              font: embeddedFont,
              color: rgb(r, g, b),
              rotate: degrees(totalRotation),
            });

            if (ann.underline) {
              const textWidth = embeddedFont.widthOfTextAtSize(
                ann.text,
                scaledFontSize
              );
              const underlineNy =
                baselineNy + (scaledFontSize * 0.14) / visualHeight;
              const start = visualToPdfPoint(
                ann.nx,
                underlineNy,
                rawW,
                rawH,
                totalRotation
              );
              const end = visualToPdfPoint(
                ann.nx + textWidth / visualWidth,
                underlineNy,
                rawW,
                rawH,
                totalRotation
              );
              addedPage.drawLine({
                start,
                end,
                thickness: Math.max(0.8, scaledFontSize * 0.065),
                color: rgb(r, g, b),
              });
            }
          } else if (ann.kind === "image") {
            const embedded =
              ann.mimeType === "image/png"
                ? await outDoc.embedPng(ann.dataUrl)
                : await outDoc.embedJpg(ann.dataUrl);
            const drawW = ann.nw * visualWidth;
            const drawH = ann.nh * visualHeight;
            const bottomLeft = visualToPdfPoint(
              ann.nx,
              ann.ny + ann.nh,
              rawW,
              rawH,
              totalRotation
            );
            addedPage.drawImage(embedded, {
              x: bottomLeft.x,
              y: bottomLeft.y,
              width: drawW,
              height: drawH,
              rotate: degrees(totalRotation),
            });
          } else if (ann.kind === "pen" || ann.kind === "highlight") {
            const { r, g, b } = hexToRgbUnit(ann.color);
            const thickness = Math.max(
              1,
              (ann.strokeWidth / 760) * visualWidth
            );
            const opacity = ann.kind === "highlight" ? 0.36 : 1;
            for (let p = 1; p < ann.points.length; p += 1) {
              const start = visualToPdfPoint(
                ann.points[p - 1].nx,
                ann.points[p - 1].ny,
                rawW,
                rawH,
                totalRotation
              );
              const end = visualToPdfPoint(
                ann.points[p].nx,
                ann.points[p].ny,
                rawW,
                rawH,
                totalRotation
              );
              addedPage.drawLine({
                start,
                end,
                thickness,
                color: rgb(r, g, b),
                opacity,
              });
            }
          } else if (ann.kind === "line") {
            const { r, g, b } = hexToRgbUnit(ann.color);
            const start = visualToPdfPoint(
              ann.x1,
              ann.y1,
              rawW,
              rawH,
              totalRotation
            );
            const end = visualToPdfPoint(
              ann.x2,
              ann.y2,
              rawW,
              rawH,
              totalRotation
            );
            addedPage.drawLine({
              start,
              end,
              thickness: Math.max(1.2, (ann.strokeWidth / 760) * visualWidth),
              color: rgb(r, g, b),
            });
          } else if (ann.kind === "rect") {
            const { r, g, b } = hexToRgbUnit(ann.color);
            const minX = Math.min(ann.x1, ann.x2);
            const maxX = Math.max(ann.x1, ann.x2);
            const minY = Math.min(ann.y1, ann.y2);
            const maxY = Math.max(ann.y1, ann.y2);
            const corners = [
              visualToPdfPoint(minX, minY, rawW, rawH, totalRotation),
              visualToPdfPoint(maxX, minY, rawW, rawH, totalRotation),
              visualToPdfPoint(maxX, maxY, rawW, rawH, totalRotation),
              visualToPdfPoint(minX, maxY, rawW, rawH, totalRotation),
            ];
            const thickness = Math.max(
              1.2,
              (ann.strokeWidth / 760) * visualWidth
            );
            for (let c = 0; c < 4; c += 1) {
              addedPage.drawLine({
                start: corners[c],
                end: corners[(c + 1) % 4],
                thickness,
                color: rgb(r, g, b),
              });
            }
          }
        }

        setProgress(Math.round(((i + 1) / pages.length) * 100));
        await new Promise((resolve) => window.setTimeout(resolve, 0));
      }

      const outBytes = await outDoc.save();
      const blob = new Blob([new Uint8Array(outBytes)], {
        type: "application/pdf",
      });
      downloadBlob(blob, `${sanitizeBaseName(file.name)}-edit.pdf`);
      setExportedOnce(true);
      setStatusMessage("PDF hasil edit selesai dibuat dan langsung diunduh.");
    } catch {
      setErrorMessage(
        "Gagal mengekspor PDF hasil edit. Pastikan teks memakai karakter Latin standar dan gambar valid."
      );
    } finally {
      setExporting(false);
    }
  };

  const activeVisualAspect = useMemo(() => {
    if (!activePage) return 3 / 4;
    const rotated = activePage.rotation === 90 || activePage.rotation === 270;
    return rotated
      ? activePage.height / activePage.width
      : activePage.width / activePage.height;
  }, [activePage]);

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <div className="flex items-center gap-3">
          <span
            className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
            style={{
              backgroundColor: "var(--brand-accent-soft)",
              color: "var(--brand-accent-ink)",
            }}
          >
            <EditPdfIcon className="w-5 h-5" />
          </span>
          <h1
            className="text-xl sm:text-2xl font-bold tracking-tight"
            style={{ color: "var(--ink-primary)" }}
          >
            Edit PDF & Download
          </h1>
        </div>
        <p className="text-sm max-w-2xl" style={{ color: "var(--ink-muted)" }}>
          Klik langsung teks asli di halaman PDF untuk mengubah isinya, atau
          tambahkan teks baru, tanda tangan, gambar PNG, coretan, stabilo,
          bentuk, serta putar dan urutkan ulang halaman.
        </p>
      </header>

      <Dropzone
        accept="application/pdf,.pdf"
        disabled={isBusy}
        compact={Boolean(file)}
        title={
          file
            ? `Aktif: ${file.name} (${formatBytes(file.size)})`
            : "Tarik file PDF ke sini untuk mulai mengedit"
        }
        subtitle="Teks PDF berbasis digital dideteksi otomatis agar bisa langsung diklik dan diubah."
        buttonLabel={file ? "Ganti PDF" : "Pilih PDF"}
        limitNote="Batasan: 1 file PDF per sesi · Disarankan maks. 50 MB per file (PDF tidak terkunci kata sandi)."
        onFilesSelected={loadPdf}
        warningMessage={
          file && hasOversizedFile([file])
            ? "Ukuran PDF melebihi 50 MB. Pengeditan di ponsel bisa terasa lebih lambat."
            : null
        }
        errorMessage={errorMessage}
      />

      {(loadingPdf || exporting) && (
        <ProgressBar value={progress} label={progressLabel} />
      )}

      {statusMessage && (
        <div
          role="status"
          aria-live="polite"
          className="dk-item-enter rounded-2xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm"
          style={{
            backgroundColor: "var(--brand-secondary-soft)",
            borderColor: "var(--brand-secondary)",
            color: "var(--brand-secondary-ink)",
          }}
        >
          <div className="flex items-start gap-2.5">
            <CheckIcon className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{statusMessage}</span>
          </div>
          {exportedOnce && (
            <button
              type="button"
              onClick={resetAll}
              disabled={exporting}
              className="btn-ghost min-h-[44px] px-4 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold shrink-0"
            >
              <RotateIcon className="w-4 h-4" />
              <span>Reset</span>
            </button>
          )}
        </div>
      )}

      {!file || !activePage ? (
        <div
          className="rounded-2xl border border-dashed p-8 text-center text-sm"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--ink-muted)",
          }}
        >
          Pilih satu file PDF di atas untuk membuka kanvas editor interaktif.
        </div>
      ) : (
        <fieldset
          disabled={isBusy}
          aria-busy={isBusy}
          className="border-0 p-0 m-0 min-w-0 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
        >
          {/* Left / Center Canvas + Page Strip */}
          <div className="lg:col-span-8 space-y-4 min-w-0">
            {/* Compact editor toolbar */}
            <div
              className="sheet-card rounded-2xl p-2.5 flex flex-wrap items-center gap-1.5"
              role="toolbar"
              aria-label="Alat anotasi PDF"
            >
              {(
                [
                  { id: "edit-text", label: "Edit Teks PDF" },
                  { id: "select", label: "Geser / Pilih" },
                  { id: "text", label: "Tambah Teks" },
                  { id: "pen", label: "Coret" },
                  { id: "highlight", label: "Stabilo" },
                  { id: "rect", label: "Kotak" },
                  { id: "line", label: "Garis" },
                ] as { id: EditorTool; label: string }[]
              ).map((item) => {
                const active = tool === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTool(item.id)}
                    className="min-h-[44px] px-3 rounded-xl border text-xs sm:text-sm font-semibold transition-colors"
                    style={{
                      backgroundColor: active
                        ? "var(--brand-accent)"
                        : "var(--surface-paper)",
                      color: active
                        ? "var(--brand-accent-on-action)"
                        : "var(--ink-primary)",
                      borderColor: active
                        ? "var(--brand-accent)"
                        : "var(--border-strong)",
                    }}
                  >
                    {item.label}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setSignatureOpen(true)}
                className="btn-ghost min-h-[44px] px-3 rounded-xl text-xs sm:text-sm font-semibold"
              >
                Tanda Tangan
              </button>

              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="btn-ghost min-h-[44px] px-3 rounded-xl text-xs sm:text-sm font-semibold"
              >
                Sisipkan PNG/JPG
              </button>
              <input
                ref={imageInputRef}
                type="file"
                accept="image/png,image/jpeg"
                className="sr-only"
                onChange={handleUploadImageOverlay}
              />

              <div className="flex items-center gap-1.5 ml-auto">
                <button
                  type="button"
                  onClick={undoLastAnnotation}
                  disabled={pageAnnotations.length === 0 || exporting}
                  className="btn-ghost min-h-[44px] px-3 rounded-xl text-xs font-medium"
                >
                  Urungkan
                </button>
                <button
                  type="button"
                  onClick={resetAll}
                  disabled={exporting}
                  className="btn-ghost min-h-[44px] px-3 rounded-xl inline-flex items-center gap-1.5 text-xs font-semibold"
                >
                  <RotateIcon className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            {/* Interactive PDF Page Stage */}
            <div
              className="sheet-card rounded-2xl p-3 sm:p-5 flex justify-center overflow-x-auto"
              style={{ backgroundColor: "var(--surface-subtle)" }}
            >
              <div
                ref={stageRef}
                onPointerDown={handleStagePointerDown}
                onPointerMove={handleStagePointerMove}
                onPointerUp={handleStagePointerUp}
                onPointerCancel={handleStagePointerUp}
                className={`relative w-full max-w-[680px] bg-white border shadow-sm select-none touch-none overflow-hidden ${
                  isBusy ? "pointer-events-none opacity-75" : ""
                }`}
                style={{
                  aspectRatio: `${activeVisualAspect}`,
                  borderColor: "var(--border-strong)",
                  cursor:
                    tool === "select" || tool === "edit-text"
                      ? "default"
                      : tool === "text"
                      ? "text"
                      : "crosshair",
                }}
              >
                {/* Base PDF page + locked original-text replacement layer (rotates together) */}
                <div
                  className="absolute top-1/2 left-1/2"
                  style={{
                    width:
                      activePage.rotation === 90 || activePage.rotation === 270
                        ? `${(1 / activeVisualAspect) * 100}%`
                        : "100%",
                    height:
                      activePage.rotation === 90 || activePage.rotation === 270
                        ? `${activeVisualAspect * 100}%`
                        : "100%",
                    transform: `translate(-50%, -50%) rotate(${activePage.rotation}deg)`,
                  }}
                >
                  <img
                    src={activePage.previewUrl}
                    alt={`Halaman ${activePage.originalNumber}`}
                    draggable={false}
                    width={activePage.width}
                    height={activePage.height}
                    className="pointer-events-none select-none w-full h-full block"
                  />

                  {/* Existing PDF Text Blocks (clickable in edit-text mode + always visible once patched) */}
                  {activePage.textBlocks.map((block) => {
                    const patch = textPatches[block.id];
                    const isSelected = selectedBlockId === block.id;
                    const isModified =
                      patch &&
                      (patch.newText !== block.originalText ||
                        Math.round(patch.fontSizePt) !==
                          Math.round(block.fontSizePt) ||
                        patch.textColor !== "#0f172a" ||
                        patch.fontFamily !== "helvetica" ||
                        patch.bold ||
                        patch.italic ||
                        patch.underline);

                    if (tool !== "edit-text" && !isModified) return null;

                    const renderedFontPx =
                      ((patch?.fontSizePt ?? block.fontSizePt) /
                        Math.max(1, activePage.originalWidthPt)) *
                      680;

                    return (
                      <button
                        key={block.id}
                        type="button"
                        data-ann-interactive="true"
                        onClick={(event) => {
                          event.stopPropagation();
                          setTool("edit-text");
                          selectTextBlock(block);
                        }}
                        title={`Klik untuk ubah teks: ${block.originalText}`}
                        aria-label={`Edit teks asli: ${patch?.newText ?? block.originalText}`}
                        className="absolute text-left leading-none whitespace-pre overflow-visible transition-colors"
                        style={{
                          left: `${block.nx * 100}%`,
                          top: `${block.ny * 100}%`,
                          minWidth: `${block.nw * 100}%`,
                          minHeight: `${block.nh * 100}%`,
                          backgroundColor: isModified
                            ? patch.coverColor
                            : isSelected
                            ? "rgba(45, 149, 201, 0.16)"
                            : "rgba(45, 149, 201, 0.05)",
                          outline: isSelected
                            ? "2px solid #2d95c9"
                            : tool === "edit-text"
                            ? "1px dashed rgba(45, 149, 201, 0.5)"
                            : "none",
                          color: isModified ? patch.textColor : "transparent",
                          fontSize: `${Math.max(9, renderedFontPx)}px`,
                          fontFamily: getCssFontFamily(
                            patch?.fontFamily ?? "helvetica"
                          ),
                          fontWeight: patch?.bold ? 700 : 400,
                          fontStyle: patch?.italic ? "italic" : "normal",
                          textDecoration: patch?.underline
                            ? "underline"
                            : "none",
                          padding: "0 1px",
                        }}
                      >
                        {isModified ? patch.newText : block.originalText}
                      </button>
                    );
                  })}
                </div>

                {/* Vector SVG Layer for pen, highlight, rect, line */}
                <svg
                  viewBox="0 0 1000 1000"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  aria-hidden="true"
                >
                  {[
                    ...pageAnnotations,
                    ...(draftStroke ? [draftStroke] : []),
                    ...(draftShape ? [draftShape] : []),
                  ].map((ann) => {
                    if (ann.kind === "pen" || ann.kind === "highlight") {
                      const d = ann.points
                        .map(
                          (p, idx) =>
                            `${idx === 0 ? "M" : "L"} ${(p.nx * 1000).toFixed(1)} ${(p.ny * 1000).toFixed(1)}`
                        )
                        .join(" ");
                      return (
                        <path
                          key={ann.id}
                          d={d}
                          fill="none"
                          stroke={ann.color}
                          strokeWidth={ann.strokeWidth * 1.4}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeOpacity={ann.kind === "highlight" ? 0.38 : 1}
                        />
                      );
                    }
                    if (ann.kind === "line") {
                      return (
                        <line
                          key={ann.id}
                          x1={ann.x1 * 1000}
                          y1={ann.y1 * 1000}
                          x2={ann.x2 * 1000}
                          y2={ann.y2 * 1000}
                          stroke={ann.color}
                          strokeWidth={ann.strokeWidth * 1.4}
                          strokeLinecap="round"
                        />
                      );
                    }
                    if (ann.kind === "rect") {
                      const x = Math.min(ann.x1, ann.x2) * 1000;
                      const y = Math.min(ann.y1, ann.y2) * 1000;
                      const w = Math.abs(ann.x2 - ann.x1) * 1000;
                      const h = Math.abs(ann.y2 - ann.y1) * 1000;
                      return (
                        <rect
                          key={ann.id}
                          x={x}
                          y={y}
                          width={w}
                          height={h}
                          fill="none"
                          stroke={ann.color}
                          strokeWidth={ann.strokeWidth * 1.4}
                        />
                      );
                    }
                    return null;
                  })}
                </svg>

                {/* Interactive Draggable Text & Image/Signature Overlays */}
                {pageAnnotations.map((ann) => {
                  const selected = ann.id === selectedAnnId;
                  if (ann.kind === "text") {
                    return (
                      <div
                        key={ann.id}
                        data-ann-interactive="true"
                        role="button"
                        tabIndex={0}
                        aria-label={`Teks: ${ann.text}`}
                        onKeyDown={(event) => {
                          if (
                            event.key === "Delete" ||
                            event.key === "Backspace"
                          ) {
                            event.preventDefault();
                            setAnnotations((prev) =>
                              prev.filter((a) => a.id !== ann.id)
                            );
                            setSelectedAnnId(null);
                          }
                        }}
                        onPointerDown={(event) => {
                          event.stopPropagation();
                          event.currentTarget.setPointerCapture(event.pointerId);
                          setSelectedAnnId(ann.id);
                          setSelectedBlockId(null);
                          const pt = getNormalizedPoint(event);
                          dragStateRef.current = {
                            id: ann.id,
                            startNx: pt.nx,
                            startNy: pt.ny,
                            origNx: ann.nx,
                            origNy: ann.ny,
                          };
                        }}
                        className="absolute px-1 py-0.5 rounded whitespace-pre cursor-move"
                        style={{
                          left: `${ann.nx * 100}%`,
                          top: `${ann.ny * 100}%`,
                          color: ann.color,
                          fontSize: `${ann.fontSize}px`,
                          fontFamily: getCssFontFamily(ann.fontFamily),
                          fontWeight: ann.bold ? 700 : 400,
                          fontStyle: ann.italic ? "italic" : "normal",
                          textDecoration: ann.underline ? "underline" : "none",
                          lineHeight: 1.15,
                          outline: selected
                            ? "2px dashed #e18939"
                            : "1px solid transparent",
                          backgroundColor: selected
                            ? "rgba(253, 243, 231, 0.72)"
                            : "transparent",
                        }}
                      >
                        {ann.text}
                      </div>
                    );
                  }

                  if (ann.kind === "image") {
                    return (
                      <div
                        key={ann.id}
                        data-ann-interactive="true"
                        role="button"
                        tabIndex={0}
                        aria-label="Gambar atau tanda tangan sisipan"
                        onKeyDown={(event) => {
                          if (
                            event.key === "Delete" ||
                            event.key === "Backspace"
                          ) {
                            event.preventDefault();
                            setAnnotations((prev) =>
                              prev.filter((a) => a.id !== ann.id)
                            );
                            setSelectedAnnId(null);
                          }
                        }}
                        onPointerDown={(event) => {
                          event.stopPropagation();
                          event.currentTarget.setPointerCapture(event.pointerId);
                          setSelectedAnnId(ann.id);
                          setSelectedBlockId(null);
                          const pt = getNormalizedPoint(event);
                          dragStateRef.current = {
                            id: ann.id,
                            startNx: pt.nx,
                            startNy: pt.ny,
                            origNx: ann.nx,
                            origNy: ann.ny,
                          };
                        }}
                        className="absolute cursor-move"
                        style={{
                          left: `${ann.nx * 100}%`,
                          top: `${ann.ny * 100}%`,
                          width: `${ann.nw * 100}%`,
                          height: `${ann.nh * 100}%`,
                          outline: selected
                            ? "2px dashed #e18939"
                            : "1px solid transparent",
                        }}
                      >
                        <img
                          src={ann.dataUrl}
                          alt="Sisipan tanda tangan atau gambar"
                          draggable={false}
                          width={240}
                          height={120}
                          className="w-full h-full object-contain pointer-events-none"
                        />
                      </div>
                    );
                  }
                  return null;
                })}
              </div>
            </div>

            {/* Page Management Strip: select, rotate, reorder, delete */}
            <div className="sheet-card rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                  className="text-sm font-semibold"
                  style={{ color: "var(--ink-primary)" }}
                >
                  Halaman Dokumen ({pages.length})
                </h2>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => rotateActivePage(90)}
                    className="btn-ghost min-h-[44px] px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium"
                  >
                    <RotateIcon className="w-4 h-4" />
                    <span>Putar 90°</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => rotateActivePage(180)}
                    className="btn-ghost min-h-[44px] px-3 rounded-lg text-xs font-medium"
                  >
                    Putar 180°
                  </button>
                </div>
              </div>

              <ol className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                {pages.map((page, index) => {
                  const isCurrent = page.id === activePage.id;
                  return (
                    <li
                      key={page.id}
                      className="rounded-xl border p-2 space-y-2"
                      style={{
                        borderColor: isCurrent
                          ? "var(--brand-accent)"
                          : "var(--border-subtle)",
                        backgroundColor: isCurrent
                          ? "var(--brand-accent-soft)"
                          : "var(--surface-paper)",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setActivePageId(page.id);
                          setSelectedAnnId(null);
                          setSelectedBlockId(null);
                        }}
                        className="w-full text-left space-y-1.5"
                      >
                        <div className="flex items-center justify-between text-xs font-mono-tabular">
                          <span
                            className="font-semibold"
                            style={{ color: "var(--ink-primary)" }}
                          >
                            #{index + 1}
                          </span>
                          {page.rotation !== 0 && (
                            <span style={{ color: "var(--brand-accent-ink)" }}>
                              {page.rotation}°
                            </span>
                          )}
                        </div>
                        <div className="w-full aspect-[3/4] rounded border bg-white overflow-hidden flex items-center justify-center">
                          <img
                            src={page.previewUrl}
                            alt={`Thumbnail halaman ${index + 1}`}
                            width={120}
                            height={160}
                            className="max-w-full max-h-full object-contain"
                            style={{ transform: `rotate(${page.rotation}deg)` }}
                          />
                        </div>
                      </button>

                      <div className="flex items-center justify-between gap-1">
                        <button
                          type="button"
                          onClick={() => movePage(index, -1)}
                          disabled={index === 0}
                          aria-label={`Pindahkan halaman ${index + 1} ke sebelumnya`}
                          className="btn-ghost w-11 h-11 rounded-md inline-flex items-center justify-center"
                        >
                          <ArrowUpIcon className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => movePage(index, 1)}
                          disabled={index === pages.length - 1}
                          aria-label={`Pindahkan halaman ${index + 1} ke berikutnya`}
                          className="btn-ghost w-11 h-11 rounded-md inline-flex items-center justify-center"
                        >
                          <ArrowDownIcon className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deletePage(page.id)}
                          disabled={pages.length <= 1}
                          aria-label={`Hapus halaman ${index + 1}`}
                          className="btn-ghost w-11 h-11 rounded-md inline-flex items-center justify-center"
                        >
                          <TrashIcon className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>

          {/* Right Panel: Existing Text Editor + Overlay Properties + Export */}
          <div className="lg:col-span-4 min-w-0">
            <MobileControlSheet
              title="Pengaturan Editor & Unduh"
              summary={`${totalPatchedCount} teks diubah, ${annotations.length} anotasi`}
            >
              {/* Existing PDF Text Replacement Panel */}
              {tool === "edit-text" && (
                <div
                  className="rounded-xl border p-3.5 space-y-3"
                  style={{
                    backgroundColor: "var(--brand-primary-soft)",
                    borderColor: "var(--brand-primary)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-xs font-bold uppercase tracking-wide"
                      style={{ color: "var(--brand-primary-ink)" }}
                    >
                      Edit Teks Asli PDF
                    </span>
                    <span
                      className="font-mono-tabular text-xs"
                      style={{ color: "var(--brand-primary-ink)" }}
                    >
                      {activePage.textBlocks.length} blok teks
                    </span>
                  </div>

                  {activePage.textBlocks.length === 0 ? (
                    <p
                      className="text-xs leading-relaxed"
                      style={{ color: "var(--ink-primary)" }}
                    >
                      Halaman ini berupa hasil pindaian gambar tanpa lapisan
                      teks digital. Gunakan alat Tambah Teks atau Kotak untuk
                      menimpa isi.
                    </p>
                  ) : !selectedTextBlock || !selectedPatch ? (
                    <p
                      className="text-xs leading-relaxed"
                      style={{ color: "var(--ink-primary)" }}
                    >
                      Klik kotak garis putus-putus pada teks di halaman PDF
                      untuk mengganti atau menghapus teks tersebut langsung di
                      posisinya.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      <div className="space-y-1">
                        <label
                          htmlFor="edit-existing-text"
                          className="block text-xs font-semibold"
                          style={{ color: "var(--ink-primary)" }}
                        >
                          Teks pengganti (kosongkan untuk menghapus teks lama)
                        </label>
                        <input
                          ref={editTextInputRef}
                          id="edit-existing-text"
                          type="text"
                          autoComplete="off"
                          value={selectedPatch.newText}
                          onChange={(event) =>
                            updateSelectedPatch({ newText: event.target.value })
                          }
                          placeholder="Ketik teks pengganti…"
                          className="w-full min-h-[44px] px-3 rounded-lg border text-sm"
                          style={{
                            backgroundColor: "var(--surface-paper)",
                            borderColor: "var(--border-strong)",
                            color: "var(--ink-primary)",
                          }}
                        />
                        <p
                          className="text-[11px] truncate"
                          style={{ color: "var(--ink-muted)" }}
                        >
                          Asli: {selectedTextBlock.originalText}
                        </p>
                      </div>

                      <div className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <label
                            htmlFor="edit-patch-size"
                            className="font-medium"
                            style={{ color: "var(--ink-primary)" }}
                          >
                            Ukuran font pengganti
                          </label>
                          <span className="font-mono-tabular font-semibold">
                            {selectedPatch.fontSizePt} pt
                          </span>
                        </div>
                        <input
                          id="edit-patch-size"
                          type="range"
                          min={7}
                          max={48}
                          value={selectedPatch.fontSizePt}
                          onChange={(event) =>
                            updateSelectedPatch({
                              fontSizePt: Number(event.target.value),
                            })
                          }
                          className="w-full accent-[#2d95c9] min-h-[44px]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <span
                          className="block text-xs font-medium"
                          style={{ color: "var(--ink-primary)" }}
                        >
                          Warna penutup latar
                        </span>
                        <div className="flex gap-2">
                          {COVER_SWATCHES.map((swatch) => (
                            <button
                              key={swatch.hex}
                              type="button"
                              aria-label={`Pilih latar penutup ${swatch.label}`}
                              aria-pressed={
                                selectedPatch.coverColor === swatch.hex
                              }
                              onClick={() =>
                                updateSelectedPatch({ coverColor: swatch.hex })
                              }
                              className="w-11 h-11 rounded-lg border-2 flex items-center justify-center"
                              style={{
                                borderColor:
                                  selectedPatch.coverColor === swatch.hex
                                    ? "var(--brand-primary)"
                                    : "var(--border-strong)",
                              }}
                            >
                              <span
                                className="w-6 h-6 rounded border"
                                style={{
                                  backgroundColor: swatch.hex,
                                  borderColor: "#cbd5e1",
                                }}
                              />
                            </button>
                          ))}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={revertSelectedPatch}
                        className="btn-ghost w-full min-h-[44px] px-3 rounded-lg text-xs font-semibold"
                      >
                        Kembalikan Teks Asli
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* New Text / General Annotation Properties */}
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor="editor-text-input"
                    className="block text-sm font-medium"
                    style={{ color: "var(--ink-primary)" }}
                  >
                    Isi teks tambahan
                  </label>
                  <input
                    id="editor-text-input"
                    name="textDraft"
                    type="text"
                    autoComplete="off"
                    value={
                      selectedAnnotation?.kind === "text"
                        ? selectedAnnotation.text
                        : textDraft
                    }
                    onChange={(event) => {
                      const val = event.target.value;
                      if (selectedAnnotation?.kind === "text") {
                        setAnnotations((prev) =>
                          prev.map((a) =>
                            a.id === selectedAnnotation.id && a.kind === "text"
                              ? { ...a, text: val }
                              : a
                          )
                        );
                      } else {
                        setTextDraft(val);
                      }
                    }}
                    placeholder="Ketik teks lalu klik halaman…"
                    className="w-full min-h-[44px] px-3 rounded-lg border text-sm"
                    style={{
                      backgroundColor: "var(--surface-paper)",
                      borderColor: "var(--border-strong)",
                      color: "var(--ink-primary)",
                    }}
                  />
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="editor-font-family"
                    className="block text-sm font-medium"
                    style={{ color: "var(--ink-primary)" }}
                  >
                    Jenis &amp; gaya font
                  </label>
                  <select
                    id="editor-font-family"
                    name="fontFamily"
                    value={
                      selectedPatch
                        ? selectedPatch.fontFamily
                        : selectedAnnotation?.kind === "text"
                        ? selectedAnnotation.fontFamily
                        : fontFamily
                    }
                    onChange={(event) => {
                      const nextFamily = event.target.value as PdfFontFamily;
                      setFontFamily(nextFamily);
                      if (selectedPatch) {
                        updateSelectedPatch({ fontFamily: nextFamily });
                      }
                      if (selectedAnnotation?.kind === "text") {
                        setAnnotations((prev) =>
                          prev.map((a) =>
                            a.id === selectedAnnotation.id && a.kind === "text"
                              ? { ...a, fontFamily: nextFamily }
                              : a
                          )
                        );
                      }
                    }}
                    className="w-full min-h-[44px] px-3 rounded-lg border text-sm"
                    style={{ borderColor: "var(--border-strong)" }}
                  >
                    {PDF_FONT_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>

                  <div
                    className="grid grid-cols-3 gap-2"
                    role="group"
                    aria-label="Gaya teks tebal, miring, dan garis bawah"
                  >
                    {(
                      [
                        {
                          key: "bold" as const,
                          label: "B",
                          aria: "Tebal (Bold)",
                          active: selectedPatch
                            ? selectedPatch.bold
                            : selectedAnnotation?.kind === "text"
                            ? selectedAnnotation.bold
                            : isBold,
                          className: "font-bold",
                        },
                        {
                          key: "italic" as const,
                          label: "I",
                          aria: "Miring (Italic)",
                          active: selectedPatch
                            ? selectedPatch.italic
                            : selectedAnnotation?.kind === "text"
                            ? selectedAnnotation.italic
                            : isItalic,
                          className: "italic font-serif",
                        },
                        {
                          key: "underline" as const,
                          label: "U",
                          aria: "Garis bawah (Underline)",
                          active: selectedPatch
                            ? selectedPatch.underline
                            : selectedAnnotation?.kind === "text"
                            ? selectedAnnotation.underline
                            : isUnderline,
                          className: "underline underline-offset-2",
                        },
                      ] as const
                    ).map((styleBtn) => (
                      <button
                        key={styleBtn.key}
                        type="button"
                        aria-label={styleBtn.aria}
                        aria-pressed={styleBtn.active}
                        onClick={() => {
                          const nextVal = !styleBtn.active;
                          if (styleBtn.key === "bold") setIsBold(nextVal);
                          if (styleBtn.key === "italic") setIsItalic(nextVal);
                          if (styleBtn.key === "underline")
                            setIsUnderline(nextVal);
                          if (selectedPatch) {
                            updateSelectedPatch({ [styleBtn.key]: nextVal });
                          }
                          if (selectedAnnotation?.kind === "text") {
                            setAnnotations((prev) =>
                              prev.map((a) =>
                                a.id === selectedAnnotation.id &&
                                a.kind === "text"
                                  ? { ...a, [styleBtn.key]: nextVal }
                                  : a
                              )
                            );
                          }
                        }}
                        className={`min-h-[44px] rounded-lg border text-sm transition-colors ${styleBtn.className}`}
                        style={{
                          backgroundColor: styleBtn.active
                            ? "var(--brand-accent)"
                            : "var(--surface-paper)",
                          color: styleBtn.active
                            ? "var(--brand-accent-on-action)"
                            : "var(--ink-primary)",
                          borderColor: styleBtn.active
                            ? "var(--brand-accent)"
                            : "var(--border-strong)",
                        }}
                      >
                        {styleBtn.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-sm">
                    <label
                      htmlFor="editor-font-size"
                      className="font-medium"
                      style={{ color: "var(--ink-primary)" }}
                    >
                      Ukuran font tambahan
                    </label>
                    <span className="font-mono-tabular text-xs font-semibold">
                      {selectedAnnotation?.kind === "text"
                        ? selectedAnnotation.fontSize
                        : fontSize}{" "}
                      pt
                    </span>
                  </div>
                  <input
                    id="editor-font-size"
                    type="range"
                    min={10}
                    max={44}
                    value={
                      selectedAnnotation?.kind === "text"
                        ? selectedAnnotation.fontSize
                        : fontSize
                    }
                    onChange={(event) => {
                      const size = Number(event.target.value);
                      setFontSize(size);
                      if (selectedAnnotation?.kind === "text") {
                        setAnnotations((prev) =>
                          prev.map((a) =>
                            a.id === selectedAnnotation.id && a.kind === "text"
                              ? { ...a, fontSize: size }
                              : a
                          )
                        );
                      }
                    }}
                    className="w-full accent-[#e18939] min-h-[44px]"
                  />
                </div>

                {selectedAnnotation?.kind === "image" && (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <label
                        htmlFor="editor-img-scale"
                        className="font-medium"
                        style={{ color: "var(--ink-primary)" }}
                      >
                        Lebar tanda tangan / gambar
                      </label>
                      <span className="font-mono-tabular text-xs font-semibold">
                        {Math.round(selectedAnnotation.nw * 100)}%
                      </span>
                    </div>
                    <input
                      id="editor-img-scale"
                      type="range"
                      min={10}
                      max={75}
                      value={Math.round(selectedAnnotation.nw * 100)}
                      onChange={(event) => {
                        const nextNw = Number(event.target.value) / 100;
                        const factor = nextNw / selectedAnnotation.nw;
                        setAnnotations((prev) =>
                          prev.map((a) =>
                            a.id === selectedAnnotation.id && a.kind === "image"
                              ? { ...a, nw: nextNw, nh: a.nh * factor }
                              : a
                          )
                        );
                      }}
                      className="w-full accent-[#e18939] min-h-[44px]"
                    />
                  </div>
                )}

                <div className="space-y-2">
                  <span
                    className="block text-sm font-medium"
                    style={{ color: "var(--ink-primary)" }}
                  >
                    {tool === "highlight"
                      ? "Warna stabilo"
                      : "Warna teks & garis"}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {(tool === "highlight"
                      ? HIGHLIGHT_SWATCHES
                      : COLOR_SWATCHES
                    ).map((swatch) => {
                      const activeColor =
                        tool === "highlight"
                          ? highlightColor
                          : selectedPatch
                          ? selectedPatch.textColor
                          : selectedAnnotation?.kind === "text"
                          ? selectedAnnotation.color
                          : strokeColor;
                      const isSelected = activeColor === swatch.hex;
                      return (
                        <button
                          key={swatch.hex}
                          type="button"
                          aria-label={`Pilih warna ${swatch.label}`}
                          aria-pressed={isSelected}
                          onClick={() => {
                            if (tool === "highlight") {
                              setHighlightColor(swatch.hex);
                            } else {
                              setStrokeColor(swatch.hex);
                              if (selectedPatch) {
                                updateSelectedPatch({ textColor: swatch.hex });
                              }
                              if (selectedAnnotation?.kind === "text") {
                                setAnnotations((prev) =>
                                  prev.map((a) =>
                                    a.id === selectedAnnotation.id &&
                                    a.kind === "text"
                                      ? { ...a, color: swatch.hex }
                                      : a
                                  )
                                );
                              }
                            }
                          }}
                          className="w-11 h-11 rounded-lg border-2 flex items-center justify-center"
                          style={{
                            borderColor: isSelected
                              ? "var(--brand-primary)"
                              : "var(--border-strong)",
                          }}
                        >
                          <span
                            className="w-6 h-6 rounded-md"
                            style={{ backgroundColor: swatch.hex }}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {(tool === "pen" || tool === "rect" || tool === "line") && (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-sm">
                      <label
                        htmlFor="editor-stroke-width"
                        className="font-medium"
                        style={{ color: "var(--ink-primary)" }}
                      >
                        Ketebalan garis
                      </label>
                      <span className="font-mono-tabular text-xs font-semibold">
                        {strokeWidth} px
                      </span>
                    </div>
                    <input
                      id="editor-stroke-width"
                      type="range"
                      min={1}
                      max={10}
                      value={strokeWidth}
                      onChange={(event) =>
                        setStrokeWidth(Number(event.target.value))
                      }
                      className="w-full accent-[#e18939] min-h-[44px]"
                    />
                  </div>
                )}

                {selectedAnnotation && (
                  <button
                    type="button"
                    onClick={deleteSelectedAnnotation}
                    className="btn-ghost w-full min-h-[44px] px-3 rounded-lg inline-flex items-center justify-center gap-2 text-xs font-semibold"
                    style={{ color: "var(--danger-ink)" }}
                  >
                    <TrashIcon className="w-4 h-4" />
                    <span>Hapus Elemen Terpilih</span>
                  </button>
                )}
              </div>

              <div
                className="pt-3 border-t space-y-2.5"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <p
                  className="text-xs leading-relaxed"
                  style={{ color: "var(--ink-muted)" }}
                >
                  Edit teks asli menutup posisi teks lama lalu menggantinya
                  dengan teks baru (tidak otomatis reflow seperti Word), cocok
                  untuk koreksi nama, angka, tanggal, atau invoice.
                </p>
                <button
                  type="button"
                  onClick={handleExportPdf}
                  disabled={exporting}
                  className="btn-primary w-full min-h-[48px] px-4 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold"
                >
                  {exporting ? (
                    <ProcessingSpinner className="w-4 h-4" />
                  ) : (
                    <DownloadIcon className="w-4 h-4" />
                  )}
                  <span>
                    {exporting ? "Menyimpan PDF…" : "Download PDF Hasil Edit"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={resetAll}
                  disabled={exporting}
                  className="btn-ghost w-full min-h-[44px] px-4 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold"
                >
                  <RotateIcon className="w-4 h-4" />
                  <span>Reset &amp; Edit PDF Lain</span>
                </button>
              </div>
            </MobileControlSheet>
          </div>
        </fieldset>
      )}

      <SignaturePadModal
        open={signatureOpen}
        onClose={() => setSignatureOpen(false)}
        onSave={(pngDataUrl) => insertImageDataUrl(pngDataUrl, "image/png")}
      />
    </div>
  );
}
