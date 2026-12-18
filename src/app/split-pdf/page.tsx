"use client";

import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
import { useEffect, useMemo, useState } from "react";
import { Dropzone } from "@/components/Dropzone";
import {
  CheckIcon,
  DownloadIcon,
  RotateIcon,
  SplitPdfIcon,
} from "@/components/Icons";
import { MobileControlSheet } from "@/components/MobileControlSheet";
import { ProcessingSpinner, ProgressBar } from "@/components/ProgressBar";
import {
  downloadBlob,
  formatBytes,
  hasOversizedFile,
  sanitizeBaseName,
} from "@/lib/format";
import { consumePendingFiles } from "@/lib/handoffStore";
import { formatPagesToRange, parsePageRanges } from "@/lib/pageRanges";
import { loadPdfDocument, renderPdfPageToDataUrl } from "@/lib/pdfClient";

type SplitMode = "range" | "all";
type RangeOutputStyle = "single" | "zip";

interface PageThumb {
  pageNumber: number;
  dataUrl: string;
}

export default function SplitPdfPage() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [thumbs, setThumbs] = useState<PageThumb[]>([]);
  const [loadingThumbs, setLoadingThumbs] = useState(false);
  const [mode, setMode] = useState<SplitMode>("range");
  const [rangeOutputStyle, setRangeOutputStyle] =
    useState<RangeOutputStyle>("single");
  const [rangeInput, setRangeInput] = useState("");
  const [selectedPages, setSelectedPages] = useState<number[]>([]);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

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
    setSuccessMessage(null);
    setFile(selected);
    setThumbs([]);
    setSelectedPages([]);
    setRangeInput("");
    setLoadingThumbs(true);

    try {
      const buffer = await selected.arrayBuffer();
      const pdfDoc = await loadPdfDocument(buffer);
      const total = pdfDoc.numPages;
      setPageCount(total);

      const initialRange = total > 1 ? `1-${Math.min(3, total)}` : "1";
      const parsed = parsePageRanges(initialRange, total);
      setRangeInput(initialRange);
      setSelectedPages(parsed.pages);

      const rendered: PageThumb[] = [];
      for (let p = 1; p <= total; p += 1) {
        const result = await renderPdfPageToDataUrl(pdfDoc, p, {
          scale: 0.42,
          maxWidth: 200,
          quality: 0.72,
        });
        rendered.push({ pageNumber: p, dataUrl: result.dataUrl });
        if (p % 4 === 0 || p === total) {
          setThumbs([...rendered]);
          await new Promise((resolve) => window.setTimeout(resolve, 0));
        }
      }
      await pdfDoc.destroy();
    } catch {
      setErrorMessage(
        "Gagal membuka PDF ini. Pastikan file tidak rusak atau terkunci kata sandi."
      );
      setFile(null);
      setPageCount(0);
    } finally {
      setLoadingThumbs(false);
    }
  };

  useEffect(() => {
    const handedOff = consumePendingFiles("/split-pdf");
    if (handedOff.length > 0) {
      void loadPdf(handedOff);
    }
  }, []);

  const parsedRange = useMemo(() => {
    if (!file || pageCount === 0) return { pages: [], groups: [], error: null };
    return parsePageRanges(rangeInput, pageCount);
  }, [file, pageCount, rangeInput]);

  const handleRangeInputChange = (value: string) => {
    setRangeInput(value);
    setSuccessMessage(null);
    if (pageCount > 0) {
      const parsed = parsePageRanges(value, pageCount);
      if (!parsed.error) {
        setSelectedPages(parsed.pages);
      }
    }
  };

  const togglePageSelection = (pageNumber: number) => {
    setSuccessMessage(null);
    setMode("range");
    setSelectedPages((prev) => {
      const exists = prev.includes(pageNumber);
      const next = exists
        ? prev.filter((p) => p !== pageNumber)
        : [...prev, pageNumber].sort((a, b) => a - b);
      setRangeInput(formatPagesToRange(next));
      return next;
    });
  };

  const applyQuickSelection = (pages: number[]) => {
    setMode("range");
    setSuccessMessage(null);
    setSelectedPages(pages);
    setRangeInput(formatPagesToRange(pages));
  };

  const resetAll = () => {
    setFile(null);
    setPageCount(0);
    setThumbs([]);
    setRangeInput("");
    setSelectedPages([]);
    setProgress(0);
    setProgressLabel("");
    setErrorMessage(null);
    setSuccessMessage(null);
  };

  const handleSplit = async () => {
    if (!file || processing) return;
    setErrorMessage(null);
    setSuccessMessage(null);

    if (mode === "range" && (parsedRange.error || parsedRange.pages.length === 0)) {
      setErrorMessage(
        parsedRange.error ?? "Pilih minimal satu halaman untuk diekstrak."
      );
      return;
    }

    setProcessing(true);
    setProgress(0);

    try {
      const bytes = await file.arrayBuffer();
      const srcDoc = await PDFDocument.load(bytes);
      const baseName = sanitizeBaseName(file.name);

      if (mode === "all") {
        const zip = new JSZip();
        const total = srcDoc.getPageCount();
        for (let i = 0; i < total; i += 1) {
          setProgressLabel(`Memisahkan halaman ${i + 1} dari ${total}…`);
          const singleDoc = await PDFDocument.create();
          const [copied] = await singleDoc.copyPages(srcDoc, [i]);
          singleDoc.addPage(copied);
          const outBytes = await singleDoc.save();
          const padded = String(i + 1).padStart(String(total).length, "0");
          zip.file(`${baseName}-hal-${padded}.pdf`, outBytes);
          setProgress(Math.round(((i + 1) / total) * 100));
          await new Promise((resolve) => window.setTimeout(resolve, 0));
        }
        const zipBlob = await zip.generateAsync({ type: "blob" });
        downloadBlob(zipBlob, `${baseName}-semua-halaman.zip`);
        setSuccessMessage(
          `Semua ${total} halaman selesai dipisah dan diunduh sebagai arsip ZIP.`
        );
      } else if (rangeOutputStyle === "single") {
        setProgressLabel("Menyusun PDF hasil ekstrak…");
        const outDoc = await PDFDocument.create();
        const indices = parsedRange.pages.map((p) => p - 1);
        const copiedPages = await outDoc.copyPages(srcDoc, indices);
        copiedPages.forEach((page) => outDoc.addPage(page));
        setProgress(100);
        const outBytes = await outDoc.save();
        const blob = new Blob([new Uint8Array(outBytes)], {
          type: "application/pdf",
        });
        downloadBlob(blob, `${baseName}-ekstrak.pdf`);
        setSuccessMessage(
          `${parsedRange.pages.length} halaman terpilih selesai diekstrak menjadi satu PDF.`
        );
      } else {
        const zip = new JSZip();
        const groups = parsedRange.groups;
        for (let g = 0; g < groups.length; g += 1) {
          const group = groups[g];
          setProgressLabel(
            `Membuat file bagian ${g + 1} dari ${groups.length}…`
          );
          const groupDoc = await PDFDocument.create();
          const copied = await groupDoc.copyPages(
            srcDoc,
            group.map((p) => p - 1)
          );
          copied.forEach((page) => groupDoc.addPage(page));
          const outBytes = await groupDoc.save();
          const label =
            group.length === 1
              ? `hal-${group[0]}`
              : `hal-${group[0]}-${group[group.length - 1]}`;
          zip.file(`${baseName}-${label}.pdf`, outBytes);
          setProgress(Math.round(((g + 1) / groups.length) * 100));
        }
        const zipBlob = await zip.generateAsync({ type: "blob" });
        downloadBlob(zipBlob, `${baseName}-rentang.zip`);
        setSuccessMessage(
          `${groups.length} bagian rentang selesai dikemas dan diunduh sebagai ZIP.`
        );
      }
    } catch {
      setErrorMessage(
        "Gagal memisahkan halaman PDF. Pastikan dokumen valid dan tidak terkunci."
      );
    } finally {
      setProcessing(false);
    }
  };

  const isBusy = loadingThumbs || processing;

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <div className="flex items-center gap-3">
          <span
            className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
            style={{
              backgroundColor: "var(--brand-primary-soft)",
              color: "var(--brand-primary-ink)",
            }}
          >
            <SplitPdfIcon className="w-5 h-5" />
          </span>
          <h1
            className="text-xl sm:text-2xl font-bold tracking-tight"
            style={{ color: "var(--ink-primary)" }}
          >
            Split PDF
          </h1>
        </div>
        <p className="text-sm max-w-2xl" style={{ color: "var(--ink-muted)" }}>
          Pilih halaman langsung dari pratinjau grid, ketik rentang halaman
          seperti 1-3, 5, atau pecah seluruh halaman ke dalam arsip ZIP.
        </p>
      </header>

      <fieldset
        disabled={isBusy}
        aria-busy={isBusy}
        className="border-0 p-0 m-0 min-w-0 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
        <div className="lg:col-span-8 space-y-4 min-w-0">
          <Dropzone
            accept="application/pdf,.pdf"
            disabled={isBusy}
            compact={Boolean(file)}
            title={
              file
                ? "Ganti file PDF"
                : "Tarik file PDF ke sini atau pilih dari perangkat"
            }
            subtitle="Pratinjau setiap halaman akan tampil otomatis untuk dipilih."
            buttonLabel={file ? "Ganti PDF" : "Pilih PDF"}
            limitNote="Batasan: 1 file PDF per sesi · Disarankan maks. 50 MB per file (PDF tidak terkunci kata sandi)."
            onFilesSelected={loadPdf}
            warningMessage={
              file && hasOversizedFile([file])
                ? "Ukuran PDF melebihi 50 MB. Memuat seluruh pratinjau halaman bisa memakan beberapa detik."
                : null
            }
            errorMessage={errorMessage}
          />

          {processing && <ProgressBar value={progress} label={progressLabel} />}

          {successMessage && (
            <div
              role="status"
              aria-live="polite"
              className="dk-item-enter rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm"
              style={{
                backgroundColor: "var(--brand-secondary-soft)",
                borderColor: "var(--brand-secondary)",
                color: "var(--brand-secondary-ink)",
              }}
            >
              <div className="flex items-start gap-2.5">
                <CheckIcon className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="font-medium">{successMessage}</span>
              </div>
              <button
                type="button"
                onClick={resetAll}
                disabled={processing}
                className="btn-ghost min-h-[44px] px-4 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold shrink-0"
              >
                <RotateIcon className="w-4 h-4" />
                <span>Reset</span>
              </button>
            </div>
          )}

          {!file ? (
            <div
              className="rounded-xl border border-dashed p-6 text-center text-sm"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--ink-muted)",
              }}
            >
              Unggah satu file PDF di atas untuk melihat grid pratinjau halaman
              dan memilih halaman yang ingin diekstrak.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2
                    className="text-sm font-semibold truncate"
                    style={{ color: "var(--ink-primary)" }}
                  >
                    {file.name}
                  </h2>
                  <p
                    className="font-mono-tabular text-xs"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    {pageCount} halaman · {formatBytes(file.size)}
                    {mode === "range"
                      ? ` · ${selectedPages.length} dipilih`
                      : " · Semua halaman akan dipisah"}
                  </p>
                </div>

                {pageCount > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        applyQuickSelection(
                          Array.from({ length: pageCount }, (_, i) => i + 1)
                        )
                      }
                      className="btn-ghost min-h-[44px] px-3 rounded-lg text-xs font-medium"
                    >
                      Pilih Semua
                    </button>
                    <button
                      type="button"
                      onClick={() => applyQuickSelection([])}
                      className="btn-ghost min-h-[44px] px-3 rounded-lg text-xs font-medium"
                    >
                      Bersihkan
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        applyQuickSelection(
                          Array.from({ length: pageCount }, (_, i) => i + 1).filter(
                            (p) => p % 2 === 1
                          )
                        )
                      }
                      className="btn-ghost min-h-[44px] px-3 rounded-lg text-xs font-medium"
                    >
                      Ganjil
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        applyQuickSelection(
                          Array.from({ length: pageCount }, (_, i) => i + 1).filter(
                            (p) => p % 2 === 0
                          )
                        )
                      }
                      className="btn-ghost min-h-[44px] px-3 rounded-lg text-xs font-medium"
                    >
                      Genap
                    </button>
                    <button
                      type="button"
                      onClick={resetAll}
                      disabled={processing}
                      className="btn-ghost min-h-[44px] px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold"
                    >
                      <RotateIcon className="w-3.5 h-3.5" />
                      <span>Reset</span>
                    </button>
                  </div>
                )}
              </div>

              {loadingThumbs && thumbs.length === 0 && (
                <ProgressBar label="Merender pratinjau halaman PDF…" />
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {thumbs.map((thumb) => {
                  const checked =
                    mode === "all" || selectedPages.includes(thumb.pageNumber);
                  return (
                    <label
                      key={thumb.pageNumber}
                      className="dk-item-enter sheet-card sheet-interactive rounded-xl p-2.5 flex flex-col gap-2"
                      style={{
                        borderColor: checked
                          ? "var(--brand-primary)"
                          : "var(--border-subtle)",
                        backgroundColor: checked
                          ? "var(--brand-primary-soft)"
                          : "var(--surface-paper)",
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="font-mono-tabular text-xs font-semibold"
                          style={{ color: "var(--ink-primary)" }}
                        >
                          Hal. {thumb.pageNumber}
                        </span>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePageSelection(thumb.pageNumber)}
                          aria-label={`Pilih halaman ${thumb.pageNumber}`}
                          className="w-4 h-4 accent-[#2d95c9]"
                        />
                      </div>
                      <img
                        src={thumb.dataUrl}
                        alt={`Pratinjau halaman ${thumb.pageNumber}`}
                        width={180}
                        height={240}
                        loading="lazy"
                        className="w-full aspect-[3/4] object-contain rounded border bg-white"
                        style={{ borderColor: "var(--border-subtle)" }}
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 min-w-0">
          <MobileControlSheet
            title="Mode Pemisahan"
            summary={
              mode === "all"
                ? "Pisah semua ke ZIP"
                : `${selectedPages.length} halaman dipilih`
            }
          >
            <div className="grid grid-cols-2 gap-2" role="tablist" aria-label="Mode Split PDF">
              <button
                type="button"
                role="tab"
                aria-selected={mode === "range"}
                onClick={() => setMode("range")}
                className="min-h-[44px] px-3 rounded-lg border text-xs sm:text-sm font-semibold"
                style={{
                  backgroundColor:
                    mode === "range"
                      ? "var(--brand-primary-soft)"
                      : "var(--surface-paper)",
                  borderColor:
                    mode === "range"
                      ? "var(--brand-primary)"
                      : "var(--border-strong)",
                  color:
                    mode === "range"
                      ? "var(--brand-primary-ink)"
                      : "var(--ink-primary)",
                }}
              >
                Rentang Halaman
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "all"}
                onClick={() => setMode("all")}
                className="min-h-[44px] px-3 rounded-lg border text-xs sm:text-sm font-semibold"
                style={{
                  backgroundColor:
                    mode === "all"
                      ? "var(--brand-primary-soft)"
                      : "var(--surface-paper)",
                  borderColor:
                    mode === "all"
                      ? "var(--brand-primary)"
                      : "var(--border-strong)",
                  color:
                    mode === "all"
                      ? "var(--brand-primary-ink)"
                      : "var(--ink-primary)",
                }}
              >
                Pisah Semua (.zip)
              </button>
            </div>

            {mode === "range" ? (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="split-range-input"
                    className="block text-sm font-medium"
                    style={{ color: "var(--ink-primary)" }}
                  >
                    Rentang halaman
                  </label>
                  <input
                    id="split-range-input"
                    name="pageRange"
                    type="text"
                    autoComplete="off"
                    spellCheck={false}
                    value={rangeInput}
                    onChange={(event) =>
                      handleRangeInputChange(event.target.value)
                    }
                    placeholder="Contoh: 1-3, 5, 8-10…"
                    className="w-full min-h-[44px] px-3 rounded-lg border font-mono-tabular text-sm"
                    style={{
                      backgroundColor: "var(--surface-paper)",
                      borderColor:
                        file && parsedRange.error
                          ? "var(--danger-border)"
                          : "var(--border-strong)",
                      color: "var(--ink-primary)",
                    }}
                  />
                  {file && parsedRange.error && (
                    <p
                      role="alert"
                      className="text-xs font-medium"
                      style={{ color: "var(--danger-ink)" }}
                    >
                      {parsedRange.error}
                    </p>
                  )}
                </div>

                <fieldset className="space-y-2">
                  <legend
                    className="text-xs font-semibold uppercase tracking-wide"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    Format output rentang
                  </legend>
                  <label
                    className="flex items-start gap-2.5 p-3 rounded-lg border min-h-[44px]"
                    style={{
                      borderColor:
                        rangeOutputStyle === "single"
                          ? "var(--brand-primary)"
                          : "var(--border-subtle)",
                    }}
                  >
                    <input
                      type="radio"
                      name="range-style"
                      checked={rangeOutputStyle === "single"}
                      onChange={() => setRangeOutputStyle("single")}
                      className="mt-1 accent-[#2d95c9]"
                    />
                    <span className="text-xs sm:text-sm">
                      <span
                        className="block font-semibold"
                        style={{ color: "var(--ink-primary)" }}
                      >
                        Satu file PDF gabungan
                      </span>
                      <span style={{ color: "var(--ink-muted)" }}>
                        Semua halaman terpilih disatukan ke satu PDF.
                      </span>
                    </span>
                  </label>
                  <label
                    className="flex items-start gap-2.5 p-3 rounded-lg border min-h-[44px]"
                    style={{
                      borderColor:
                        rangeOutputStyle === "zip"
                          ? "var(--brand-primary)"
                          : "var(--border-subtle)",
                    }}
                  >
                    <input
                      type="radio"
                      name="range-style"
                      checked={rangeOutputStyle === "zip"}
                      onChange={() => setRangeOutputStyle("zip")}
                      className="mt-1 accent-[#2d95c9]"
                    />
                    <span className="text-xs sm:text-sm">
                      <span
                        className="block font-semibold"
                        style={{ color: "var(--ink-primary)" }}
                      >
                        Pisah tiap rentang (.zip)
                      </span>
                      <span style={{ color: "var(--ink-muted)" }}>
                        Setiap bagian koma menjadi file PDF terpisah.
                      </span>
                    </span>
                  </label>
                </fieldset>
              </div>
            ) : (
              <p className="text-xs sm:text-sm leading-relaxed" style={{ color: "var(--ink-muted)" }}>
                Setiap halaman dalam dokumen akan diekspor menjadi satu file PDF
                sendiri lalu dikemas dalam satu arsip ZIP.
              </p>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleSplit}
                disabled={
                  !file ||
                  processing ||
                  (mode === "range" &&
                    (Boolean(parsedRange.error) || parsedRange.pages.length === 0))
                }
                className="btn-primary w-full min-h-[48px] px-4 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold"
              >
                {processing ? (
                  <ProcessingSpinner className="w-4 h-4" />
                ) : (
                  <DownloadIcon className="w-4 h-4" />
                )}
                <span>
                  {processing
                    ? "Memisahkan PDF…"
                    : mode === "all"
                    ? `Pisah Semua (${pageCount} Hal.) ke ZIP`
                    : `Ekstrak ${selectedPages.length} Halaman`}
                </span>
              </button>

              {file && (
                <button
                  type="button"
                  onClick={resetAll}
                  disabled={processing}
                  className="btn-ghost w-full min-h-[44px] px-4 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold"
                >
                  <RotateIcon className="w-4 h-4" />
                  <span>Reset &amp; Pisah PDF Lain</span>
                </button>
              )}
            </div>
          </MobileControlSheet>
        </div>
      </fieldset>
    </div>
  );
}
