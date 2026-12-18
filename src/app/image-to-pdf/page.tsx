"use client";

import { PDFDocument } from "pdf-lib";
import { useEffect, useMemo, useRef, useState } from "react";
import { Dropzone } from "@/components/Dropzone";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CheckIcon,
  DownloadIcon,
  ImageToPdfIcon,
  RotateIcon,
  TrashIcon,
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
import {
  PAGE_DIMENSIONS_PT,
  type PdfMarginPreset,
  type PdfOrientation,
  type PdfPagePreset,
  computeImagePdfLayout,
} from "@/lib/pageSizes";

interface ImageEntry {
  id: string;
  file: File;
  previewUrl: string;
  width: number;
  height: number;
}

const SUPPORTED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function readImageDimensions(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error("Gagal memuat gambar."));
    img.src = url;
  });
}

/**
 * Normalizes any supported image (JPG, PNG, WebP) through an offscreen canvas so
 * WebP converts cleanly and phone EXIF orientation is baked upright before pdf-lib embed.
 */
async function rasterizeForPdf(
  url: string,
  mimeType: string
): Promise<{ bytes: Uint8Array; format: "png" | "jpg"; width: number; height: number }> {
  const img = new window.Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("Gagal merender gambar."));
    img.src = url;
  });

  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, img.naturalWidth);
  canvas.height = Math.max(1, img.naturalHeight);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D tidak tersedia.");

  const usePng = mimeType === "image/png";
  if (!usePng) {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const outMime = usePng ? "image/png" : "image/jpeg";
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => (result ? resolve(result) : reject(new Error("Gagal encode gambar."))),
      outMime,
      0.92
    );
  });

  const width = canvas.width;
  const height = canvas.height;
  canvas.width = 0;
  canvas.height = 0;

  return {
    bytes: new Uint8Array(await blob.arrayBuffer()),
    format: usePng ? "png" : "jpg",
    width,
    height,
  };
}

export default function ImageToPdfPage() {
  const [entries, setEntries] = useState<ImageEntry[]>([]);
  const [pagePreset, setPagePreset] = useState<PdfPagePreset>("a4");
  const [orientation, setOrientation] = useState<PdfOrientation>("auto");
  const [marginPreset, setMarginPreset] = useState<PdfMarginPreset>("small");
  const [outputName, setOutputName] = useState("sdmkit-gambar-ke-pdf");
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [converting, setConverting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);

  const previewUrlsRef = useRef<Set<string>>(new Set());

  const addImages = async (incoming: File[]) => {
    setErrorMessage(null);
    setResultBlob(null);
    const valid: File[] = [];
    const rejected: string[] = [];

    for (const file of incoming) {
      if (SUPPORTED_TYPES.has(file.type)) {
        valid.push(file);
      } else {
        rejected.push(file.name);
      }
    }

    if (rejected.length > 0) {
      setErrorMessage(
        `Format tidak didukung untuk: ${rejected.slice(0, 3).join(", ")}. Gunakan JPG, PNG, atau WebP.`
      );
    }

    if (valid.length === 0) return;

    setLoadingFiles(true);
    const created: ImageEntry[] = [];

    for (const file of valid) {
      const previewUrl = URL.createObjectURL(file);
      try {
        const { width, height } = await readImageDimensions(previewUrl);
        previewUrlsRef.current.add(previewUrl);
        created.push({
          id: `${file.name}-${file.size}-${crypto.randomUUID()}`,
          file,
          previewUrl,
          width,
          height,
        });
      } catch {
        URL.revokeObjectURL(previewUrl);
      }
    }

    if (created.length > 0) {
      setEntries((prev) => [...prev, ...created]);
    }
    setLoadingFiles(false);
  };

  useEffect(() => {
    const handedOff = consumePendingFiles("/image-to-pdf");
    if (handedOff.length > 0) {
      void addImages(handedOff);
    }
    const urls = previewUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const moveEntry = (index: number, direction: -1 | 1) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= entries.length) return;
    setResultBlob(null);
    setEntries((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(nextIndex, 0, moved);
      return next;
    });
  };

  const reorderByIds = (sourceId: string, targetId: string) => {
    if (sourceId === targetId) return;
    setResultBlob(null);
    setEntries((prev) => {
      const sourceIdx = prev.findIndex((item) => item.id === sourceId);
      const targetIdx = prev.findIndex((item) => item.id === targetId);
      if (sourceIdx === -1 || targetIdx === -1) return prev;
      const next = [...prev];
      const [moved] = next.splice(sourceIdx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
  };

  const removeEntry = (id: string) => {
    setResultBlob(null);
    setEntries((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
        previewUrlsRef.current.delete(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  const resetAll = () => {
    entries.forEach((item) => {
      URL.revokeObjectURL(item.previewUrl);
      previewUrlsRef.current.delete(item.previewUrl);
    });
    setEntries([]);
    setResultBlob(null);
    setProgress(0);
    setProgressLabel("");
    setErrorMessage(null);
  };

  const handleConvert = async () => {
    if (entries.length === 0 || converting) return;
    setConverting(true);
    setErrorMessage(null);
    setResultBlob(null);
    setProgress(0);

    try {
      const pdfDoc = await PDFDocument.create();

      for (let i = 0; i < entries.length; i += 1) {
        const entry = entries[i];
        setProgressLabel(
          `Menyusun gambar ${i + 1} dari ${entries.length}: ${entry.file.name}…`
        );
        const raster = await rasterizeForPdf(entry.previewUrl, entry.file.type);
        const embedded =
          raster.format === "png"
            ? await pdfDoc.embedPng(raster.bytes)
            : await pdfDoc.embedJpg(raster.bytes);

        const placement = computeImagePdfLayout(
          raster.width,
          raster.height,
          pagePreset,
          orientation,
          marginPreset
        );
        const page = pdfDoc.addPage([placement.pageWidth, placement.pageHeight]);
        page.drawImage(embedded, {
          x: placement.x,
          y: placement.y,
          width: placement.drawWidth,
          height: placement.drawHeight,
        });

        setProgress(Math.round(((i + 1) / entries.length) * 100));
        await new Promise((resolve) => window.setTimeout(resolve, 0));
      }

      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([new Uint8Array(pdfBytes)], {
        type: "application/pdf",
      });
      setResultBlob(blob);
    } catch {
      setErrorMessage(
        "Gagal mengonversi gambar ke PDF. Pastikan semua file gambar valid dan tidak rusak."
      );
    } finally {
      setConverting(false);
    }
  };

  const warningMessage = useMemo(() => {
    const files = entries.map((e) => e.file);
    return hasOversizedFile(files)
      ? "Ada gambar berukuran di atas 50 MB. Konversi di ponsel dapat memakan memori lebih besar."
      : null;
  }, [entries]);

  const isBusy = loadingFiles || converting;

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
            <ImageToPdfIcon className="w-5 h-5" />
          </span>
          <h1
            className="text-xl sm:text-2xl font-bold tracking-tight"
            style={{ color: "var(--ink-primary)" }}
          >
            Gambar ke PDF
          </h1>
        </div>
        <p className="text-sm max-w-2xl" style={{ color: "var(--ink-muted)" }}>
          Gabungkan satu atau banyak foto JPG, PNG, atau WebP menjadi satu file
          PDF dengan ukuran kertas A4, F4, Letter, atau mengikuti dimensi asli
          gambar.
        </p>
      </header>

      <fieldset
        disabled={isBusy}
        aria-busy={isBusy}
        className="border-0 p-0 m-0 min-w-0 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
        <div className="lg:col-span-8 space-y-4 min-w-0">
          <Dropzone
            accept="image/jpeg,image/png,image/webp"
            multiple
            disabled={isBusy}
            compact={entries.length > 0}
            title={
              entries.length > 0
                ? "Tambah gambar lain ke urutan PDF"
                : "Tarik satu atau banyak foto ke sini"
            }
            subtitle="Format JPG, JPEG, PNG, dan WebP. Urutan halaman bisa digeser sebelum dikonversi."
            buttonLabel={entries.length > 0 ? "Tambah Gambar" : "Pilih Gambar"}
            limitNote="Batasan: format JPG/PNG/WebP · Disarankan maks. 50 MB per gambar (mengikuti RAM browser)."
            onFilesSelected={addImages}
            warningMessage={warningMessage}
            errorMessage={errorMessage}
          />

          {loadingFiles && <ProgressBar label="Membaca dimensi dan pratinjau gambar…" />}

          {converting && <ProgressBar value={progress} label={progressLabel} />}

          {resultBlob && (
            <div
              role="status"
              aria-live="polite"
              className="dk-item-enter rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              style={{
                backgroundColor: "var(--brand-secondary-soft)",
                borderColor: "var(--brand-secondary)",
                color: "var(--brand-secondary-ink)",
              }}
            >
              <div className="flex items-start gap-2.5 text-sm">
                <CheckIcon className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">
                    PDF selesai dibuat dari {entries.length} gambar.
                  </p>
                  <p className="font-mono-tabular text-xs mt-0.5">
                    Ukuran file akhir: {formatBytes(resultBlob.size)}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    downloadBlob(
                      resultBlob,
                      `${sanitizeBaseName(outputName)}.pdf`
                    )
                  }
                  disabled={isBusy}
                  className="btn-secondary min-h-[44px] px-4 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold"
                >
                  <DownloadIcon className="w-4 h-4" />
                  <span>Unduh PDF</span>
                </button>
                <button
                  type="button"
                  onClick={resetAll}
                  disabled={isBusy}
                  className="btn-ghost min-h-[44px] px-4 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold"
                >
                  <RotateIcon className="w-4 h-4" />
                  <span>Reset</span>
                </button>
              </div>
            </div>
          )}

          {entries.length === 0 ? (
            <div
              className="rounded-2xl border border-dashed p-6 text-center text-sm"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--ink-muted)",
              }}
            >
              Belum ada gambar dipilih. Unggah foto scan, kwitansi, atau dokumen
              di atas untuk menyusunnya menjadi PDF.
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2
                  className="text-sm font-semibold"
                  style={{ color: "var(--ink-primary)" }}
                >
                  Urutan Halaman ({entries.length} gambar)
                </h2>
                <button
                  type="button"
                  onClick={resetAll}
                  disabled={isBusy}
                  className="btn-ghost min-h-[44px] px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold"
                >
                  <RotateIcon className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
              </div>

              <ol className="space-y-2.5">
                {entries.map((entry, idx) => (
                  <li
                    key={entry.id}
                    draggable={!isBusy}
                    onDragStart={() => {
                      if (!isBusy) setDraggedId(entry.id);
                    }}
                    onDragOver={(event) => {
                      event.preventDefault();
                      event.dataTransfer.dropEffect = "move";
                    }}
                    onDrop={(event) => {
                      event.preventDefault();
                      if (draggedId) reorderByIds(draggedId, entry.id);
                      setDraggedId(null);
                    }}
                    onDragEnd={() => setDraggedId(null)}
                    className="dk-item-enter sheet-card rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 select-none"
                    style={{
                      borderColor:
                        draggedId === entry.id
                          ? "var(--brand-accent)"
                          : "var(--border-subtle)",
                      opacity: draggedId === entry.id ? 0.7 : 1,
                    }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="font-mono-tabular w-7 h-7 rounded-md flex items-center justify-center text-xs font-bold shrink-0"
                        style={{
                          backgroundColor: "var(--brand-primary-soft)",
                          color: "var(--brand-primary-ink)",
                        }}
                      >
                        {idx + 1}
                      </span>

                      <img
                        src={entry.previewUrl}
                        alt={`Pratinjau ${entry.file.name}`}
                        width={52}
                        height={52}
                        className="w-13 h-13 object-cover rounded-lg border bg-white shrink-0"
                        style={{ borderColor: "var(--border-subtle)" }}
                      />

                      <div className="min-w-0">
                        <p
                          className="text-sm font-semibold truncate"
                          style={{ color: "var(--ink-primary)" }}
                        >
                          {entry.file.name}
                        </p>
                        <p
                          className="font-mono-tabular text-xs mt-0.5"
                          style={{ color: "var(--ink-muted)" }}
                        >
                          {entry.width} × {entry.height} px ·{" "}
                          {formatBytes(entry.file.size)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 justify-end shrink-0">
                      <button
                        type="button"
                        onClick={() => moveEntry(idx, -1)}
                        disabled={idx === 0 || isBusy}
                        aria-label={`Pindahkan ${entry.file.name} ke atas`}
                        className="btn-ghost w-11 h-11 rounded-lg inline-flex items-center justify-center"
                      >
                        <ArrowUpIcon className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveEntry(idx, 1)}
                        disabled={idx === entries.length - 1 || isBusy}
                        aria-label={`Pindahkan ${entry.file.name} ke bawah`}
                        className="btn-ghost w-11 h-11 rounded-lg inline-flex items-center justify-center"
                      >
                        <ArrowDownIcon className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeEntry(entry.id)}
                        disabled={isBusy}
                        aria-label={`Hapus ${entry.file.name} dari urutan`}
                        className="btn-ghost w-11 h-11 rounded-lg inline-flex items-center justify-center"
                      >
                        <TrashIcon className="w-4 h-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 min-w-0">
          <MobileControlSheet
            title="Pengaturan Halaman PDF"
            summary={`${pagePreset.toUpperCase()} · ${entries.length} gambar`}
          >
            <div className="space-y-1.5">
              <label
                htmlFor="img2pdf-page"
                className="block text-sm font-medium"
                style={{ color: "var(--ink-primary)" }}
              >
                Ukuran kertas
              </label>
              <select
                id="img2pdf-page"
                value={pagePreset}
                onChange={(event) => {
                  setPagePreset(event.target.value as PdfPagePreset);
                  setResultBlob(null);
                }}
                className="w-full min-h-[44px] px-3 rounded-lg border text-sm"
                style={{ borderColor: "var(--border-strong)" }}
              >
                <option value="a4">{PAGE_DIMENSIONS_PT.a4.label}</option>
                <option value="f4">{PAGE_DIMENSIONS_PT.f4.label}</option>
                <option value="letter">{PAGE_DIMENSIONS_PT.letter.label}</option>
                <option value="fit">Sesuai Ukuran Gambar</option>
              </select>
            </div>

            {pagePreset !== "fit" && (
              <div className="space-y-1.5">
                <label
                  htmlFor="img2pdf-orient"
                  className="block text-sm font-medium"
                  style={{ color: "var(--ink-primary)" }}
                >
                  Orientasi halaman
                </label>
                <select
                  id="img2pdf-orient"
                  value={orientation}
                  onChange={(event) => {
                    setOrientation(event.target.value as PdfOrientation);
                    setResultBlob(null);
                  }}
                  className="w-full min-h-[44px] px-3 rounded-lg border text-sm"
                  style={{ borderColor: "var(--border-strong)" }}
                >
                  <option value="auto">Otomatis (Ikuti Gambar)</option>
                  <option value="portrait">Potret (Berdiri)</option>
                  <option value="landscape">Lanskap (Mendatar)</option>
                </select>
              </div>
            )}

            <div className="space-y-1.5">
              <label
                htmlFor="img2pdf-margin"
                className="block text-sm font-medium"
                style={{ color: "var(--ink-primary)" }}
              >
                Margin tepi
              </label>
              <select
                id="img2pdf-margin"
                value={marginPreset}
                onChange={(event) => {
                  setMarginPreset(event.target.value as PdfMarginPreset);
                  setResultBlob(null);
                }}
                className="w-full min-h-[44px] px-3 rounded-lg border text-sm"
                style={{ borderColor: "var(--border-strong)" }}
              >
                <option value="none">Tanpa Margin (0 mm)</option>
                <option value="small">Kecil (10 mm)</option>
                <option value="medium">Sedang (20 mm)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="img2pdf-name"
                className="block text-sm font-medium"
                style={{ color: "var(--ink-primary)" }}
              >
                Nama file hasil
              </label>
              <input
                id="img2pdf-name"
                type="text"
                autoComplete="off"
                value={outputName}
                onChange={(event) => setOutputName(event.target.value)}
                placeholder="sdmkit-gambar-ke-pdf…"
                className="w-full min-h-[44px] px-3 rounded-lg border text-sm"
                style={{
                  backgroundColor: "var(--surface-paper)",
                  borderColor: "var(--border-strong)",
                  color: "var(--ink-primary)",
                }}
              />
            </div>

            <div className="space-y-2.5 pt-1">
              <button
                type="button"
                onClick={handleConvert}
                disabled={entries.length === 0 || isBusy}
                className="btn-primary w-full min-h-[48px] px-4 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold"
              >
                {converting ? (
                  <>
                    <ProcessingSpinner className="w-4 h-4" />
                    <span>Membuat PDF…</span>
                  </>
                ) : (
                  `Ubah ${entries.length > 0 ? `${entries.length} Gambar` : "Gambar"} ke PDF`
                )}
              </button>

              {entries.length > 0 && (
                <button
                  type="button"
                  onClick={resetAll}
                  disabled={isBusy}
                  className="btn-ghost w-full min-h-[44px] px-4 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold"
                >
                  <RotateIcon className="w-4 h-4" />
                  <span>Reset &amp; Pilih Gambar Lain</span>
                </button>
              )}
            </div>
          </MobileControlSheet>
        </div>
      </fieldset>
    </div>
  );
}
