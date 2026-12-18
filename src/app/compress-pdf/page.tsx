"use client";

import JSZip from "jszip";
import { PDFDocument } from "pdf-lib";
import { useEffect, useMemo, useState } from "react";
import { Dropzone } from "@/components/Dropzone";
import {
  CheckIcon,
  CompressPdfIcon,
  DownloadIcon,
  RotateIcon,
  TrashIcon,
} from "@/components/Icons";
import { MobileControlSheet } from "@/components/MobileControlSheet";
import { ProcessingSpinner, ProgressBar } from "@/components/ProgressBar";
import {
  calcSavingsPercent,
  downloadBlob,
  formatBytes,
  hasOversizedFile,
  sanitizeBaseName,
} from "@/lib/format";
import { consumePendingFiles } from "@/lib/handoffStore";
import { loadPdfDocument, renderPdfPageToDataUrl } from "@/lib/pdfClient";

type CompressionLevel = "low" | "medium" | "high";

const MAX_PDF_FILES = 10;

interface PdfCompressItem {
  id: string;
  file: File;
  pageCount: number;
  previewThumb: string | null;
  resultBlob: Blob | null;
  resultName: string | null;
  status: "idle" | "processing" | "done" | "error";
  error?: string;
}

const LEVEL_CONFIG: Record<
  CompressionLevel,
  { label: string; detail: string; scale: number; jpegQuality: number }
> = {
  low: {
    label: "Rendah (Kualitas Tinggi)",
    detail: "Ketajaman teks dan foto tetap terjaga, penghematan ringan.",
    scale: 1.5,
    jpegQuality: 0.85,
  },
  medium: {
    label: "Sedang (Seimbang)",
    detail: "Seimbang untuk dokumen kantor, kontrak, dan lampiran email.",
    scale: 1.15,
    jpegQuality: 0.68,
  },
  high: {
    label: "Tinggi (Ukuran Terkecil)",
    detail: "Resolusi lebih ringkas untuk batas unggah formulir ketat.",
    scale: 0.85,
    jpegQuality: 0.48,
  },
};

export default function CompressPdfPage() {
  const [items, setItems] = useState<PdfCompressItem[]>([]);
  const [level, setLevel] = useState<CompressionLevel>("medium");
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [limitNotice, setLimitNotice] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const addPdfFiles = async (incoming: File[]) => {
    setErrorMessage(null);
    setLimitNotice(null);
    setStatusNotice(null);

    const validPdfs: File[] = [];
    const invalidNames: string[] = [];

    for (const file of incoming) {
      if (
        file.type === "application/pdf" ||
        file.name.toLowerCase().endsWith(".pdf")
      ) {
        validPdfs.push(file);
      } else {
        invalidNames.push(file.name);
      }
    }

    if (invalidNames.length > 0) {
      setErrorMessage(
        `Format harus PDF (.pdf). Dilewati: ${invalidNames.slice(0, 3).join(", ")}.`
      );
    }

    if (validPdfs.length === 0) return;

    const remainingSlots = MAX_PDF_FILES - items.length;
    if (remainingSlots <= 0) {
      setLimitNotice(
        `Batas maksimal ${MAX_PDF_FILES} dokumen PDF sudah tercapai. Hapus salah satu file untuk menambahkan yang baru.`
      );
      return;
    }

    const accepted = validPdfs.slice(0, remainingSlots);
    if (validPdfs.length > remainingSlots) {
      setLimitNotice(
        `Maksimal ${MAX_PDF_FILES} dokumen PDF per sesi. Hanya ${accepted.length} file pertama yang dimasukkan.`
      );
    }

    setLoadingFiles(true);
    const created: PdfCompressItem[] = [];
    const failedRead: string[] = [];

    for (const file of accepted) {
      try {
        const buffer = await file.arrayBuffer();
        const pdfDoc = await loadPdfDocument(buffer);
        const pageCount = pdfDoc.numPages;
        let previewThumb: string | null = null;
        try {
          const firstPage = await renderPdfPageToDataUrl(pdfDoc, 1, {
            scale: 0.48,
            maxWidth: 160,
            quality: 0.72,
          });
          previewThumb = firstPage.dataUrl;
        } catch {
          previewThumb = null;
        }
        await pdfDoc.destroy();
        created.push({
          id: `${file.name}-${file.size}-${crypto.randomUUID()}`,
          file,
          pageCount,
          previewThumb,
          resultBlob: null,
          resultName: null,
          status: "idle",
        });
      } catch {
        failedRead.push(file.name);
      }
    }

    if (failedRead.length > 0) {
      setErrorMessage(
        `Gagal membaca: ${failedRead.join(", ")}. Pastikan PDF tidak rusak atau terkunci kata sandi.`
      );
    }

    if (created.length > 0) {
      setItems((prev) => [...prev, ...created].slice(0, MAX_PDF_FILES));
    }
    setLoadingFiles(false);
  };

  useEffect(() => {
    const handedOff = consumePendingFiles("/compress-pdf");
    if (handedOff.length > 0) {
      void addPdfFiles(handedOff);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const removeItem = (id: string) => {
    setLimitNotice(null);
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const clearAll = () => {
    setItems([]);
    setProgress(0);
    setProgressLabel("");
    setErrorMessage(null);
    setLimitNotice(null);
    setStatusNotice(null);
  };

  const handleCompressAll = async () => {
    if (items.length === 0 || processing) return;
    setProcessing(true);
    setErrorMessage(null);
    setStatusNotice(null);
    setProgress(0);

    const preset = LEVEL_CONFIG[level];
    const totalPagesAll = Math.max(
      1,
      items.reduce((sum, item) => sum + Math.max(1, item.pageCount), 0)
    );
    let processedPages = 0;
    let successCount = 0;

    for (let idx = 0; idx < items.length; idx += 1) {
      const current = items[idx];
      setItems((prev) =>
        prev.map((item) =>
          item.id === current.id
            ? { ...item, status: "processing", error: undefined }
            : item
        )
      );

      try {
        const buffer = await current.file.arrayBuffer();
        const srcDoc = await loadPdfDocument(buffer);
        const outDoc = await PDFDocument.create();
        const total = srcDoc.numPages;

        for (let pageNum = 1; pageNum <= total; pageNum += 1) {
          setProgressLabel(
            `Dokumen ${idx + 1}/${items.length} (${current.file.name}) · halaman ${pageNum}/${total}…`
          );
          const rendered = await renderPdfPageToDataUrl(srcDoc, pageNum, {
            scale: preset.scale,
            mimeType: "image/jpeg",
            quality: preset.jpegQuality,
          });

          const jpgImage = await outDoc.embedJpg(rendered.dataUrl);
          const page = outDoc.addPage([
            rendered.originalWidth,
            rendered.originalHeight,
          ]);
          page.drawImage(jpgImage, {
            x: 0,
            y: 0,
            width: rendered.originalWidth,
            height: rendered.originalHeight,
          });

          processedPages += 1;
          setProgress(
            Math.min(100, Math.round((processedPages / totalPagesAll) * 100))
          );
          await new Promise((resolve) => window.setTimeout(resolve, 0));
        }

        await srcDoc.destroy();
        const compressedBytes = await outDoc.save({ useObjectStreams: true });
        const blob = new Blob([new Uint8Array(compressedBytes)], {
          type: "application/pdf",
        });
        const outName = `${sanitizeBaseName(current.file.name)}-kompres.pdf`;

        setItems((prev) =>
          prev.map((item) =>
            item.id === current.id
              ? {
                  ...item,
                  resultBlob: blob,
                  resultName: outName,
                  status: "done",
                }
              : item
          )
        );
        successCount += 1;
      } catch {
        processedPages += Math.max(1, current.pageCount);
        setProgress(
          Math.min(100, Math.round((processedPages / totalPagesAll) * 100))
        );
        setItems((prev) =>
          prev.map((item) =>
            item.id === current.id
              ? {
                  ...item,
                  status: "error",
                  error:
                    "Gagal mengompres file ini. Pastikan PDF tidak terenkripsi.",
                }
              : item
          )
        );
      }
    }

    setProcessing(false);
    if (successCount > 0) {
      setStatusNotice(`Selesai mengompres ${successCount} dari ${items.length} dokumen PDF.`);
    }
  };

  const downloadAllZip = async () => {
    const ready = items.filter((item) => item.resultBlob && item.resultName);
    if (ready.length === 0) return;

    const zip = new JSZip();
    const usedNames = new Set<string>();

    for (const item of ready) {
      let name = item.resultName!;
      if (usedNames.has(name)) {
        const stem = name.replace(/\.pdf$/i, "");
        let suffix = 2;
        while (usedNames.has(`${stem}-${suffix}.pdf`)) suffix += 1;
        name = `${stem}-${suffix}.pdf`;
      }
      usedNames.add(name);
      zip.file(name, item.resultBlob!);
    }

    const zipBlob = await zip.generateAsync({ type: "blob" });
    downloadBlob(zipBlob, "sdmkit-pdf-kompres.zip");
  };

  const summary = useMemo(() => {
    const done = items.filter((item) => item.resultBlob);
    const totalBefore = done.reduce((sum, item) => sum + item.file.size, 0);
    const totalAfter = done.reduce(
      (sum, item) => sum + (item.resultBlob?.size ?? 0),
      0
    );
    return {
      doneCount: done.length,
      totalBefore,
      totalAfter,
      savings: calcSavingsPercent(totalBefore, totalAfter),
    };
  }, [items]);

  const warningMessage = useMemo(() => {
    if (limitNotice) return limitNotice;
    const files = items.map((item) => item.file);
    return hasOversizedFile(files)
      ? "Ada dokumen di atas 50 MB. Proses kompresi batch di perangkat mobile memerlukan memori ekstra."
      : null;
  }, [items, limitNotice]);

  const isBusy = loadingFiles || processing;

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <div className="flex items-center gap-3">
          <span
            className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
            style={{
              backgroundColor: "var(--brand-secondary-soft)",
              color: "var(--brand-secondary-ink)",
            }}
          >
            <CompressPdfIcon className="w-5 h-5" />
          </span>
          <h1
            className="text-xl sm:text-2xl font-bold tracking-tight"
            style={{ color: "var(--ink-primary)" }}
          >
            Kompres PDF
          </h1>
        </div>
        <p className="text-sm max-w-2xl" style={{ color: "var(--ink-muted)" }}>
          Kompres hingga 10 dokumen PDF sekaligus di browser. Unduh satu per
          satu atau kemas seluruh hasil dalam satu arsip ZIP.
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
            multiple
            disabled={isBusy}
            compact={items.length > 0}
            title={
              items.length > 0
                ? `Tambah dokumen PDF (${items.length}/${MAX_PDF_FILES})`
                : "Tarik hingga 10 file PDF ke sini atau pilih dari perangkat"
            }
            subtitle="Mendukung pemrosesan batch sampai 10 file PDF sekaligus dengan ukuran cetak tetap terjaga."
            buttonLabel={items.length > 0 ? "Tambah PDF" : "Pilih PDF"}
            limitNote="Batasan: maks. 10 file PDF per antrean · Disarankan maks. 50 MB per file (PDF tidak terkunci kata sandi)."
            onFilesSelected={addPdfFiles}
            warningMessage={warningMessage}
            errorMessage={errorMessage}
          />

          {loadingFiles && (
            <ProgressBar label="Membaca jumlah halaman dan pratinjau dokumen PDF…" />
          )}

          {processing && <ProgressBar value={progress} label={progressLabel} />}

          {statusNotice && summary.doneCount > 0 && (
            <div
              role="status"
              aria-live="polite"
              className="dk-item-enter rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              style={{
                backgroundColor:
                  summary.savings > 0
                    ? "var(--brand-secondary-soft)"
                    : "var(--brand-accent-soft)",
                borderColor:
                  summary.savings > 0
                    ? "var(--brand-secondary)"
                    : "var(--brand-accent)",
                color:
                  summary.savings > 0
                    ? "var(--brand-secondary-ink)"
                    : "var(--brand-accent-ink)",
              }}
            >
              <div className="flex items-start gap-2.5 text-sm">
                <CheckIcon className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">{statusNotice}</p>
                  <p className="font-mono-tabular text-xs mt-0.5">
                    Total: {formatBytes(summary.totalBefore)} menjadi{" "}
                    {formatBytes(summary.totalAfter)} (
                    {summary.savings >= 0
                      ? `Hemat ${summary.savings}%`
                      : `Bertambah ${Math.abs(summary.savings)}%`}
                    )
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={downloadAllZip}
                  disabled={processing}
                  className="btn-secondary min-h-[44px] px-4 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold"
                >
                  <DownloadIcon className="w-4 h-4" />
                  <span>Unduh Semua (.zip)</span>
                </button>
                <button
                  type="button"
                  onClick={clearAll}
                  disabled={processing}
                  className="btn-ghost min-h-[44px] px-4 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold"
                >
                  <RotateIcon className="w-4 h-4" />
                  <span>Reset</span>
                </button>
              </div>
            </div>
          )}

          {items.length === 0 ? (
            <div
              className="rounded-2xl border border-dashed p-6 text-center text-sm"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--ink-muted)",
              }}
            >
              Belum ada dokumen PDF di antrean. Unggah 1 sampai 10 file PDF di
              atas untuk memilih tingkat kompresi.
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2
                  className="text-sm font-semibold"
                  style={{ color: "var(--ink-primary)" }}
                >
                  Antrean Dokumen ({items.length}/{MAX_PDF_FILES})
                </h2>
                <button
                  type="button"
                  onClick={clearAll}
                  disabled={processing}
                  className="btn-ghost min-h-[44px] px-3 rounded-lg text-xs font-medium"
                >
                  Hapus Semua
                </button>
              </div>

              <ul className="space-y-2.5">
                {items.map((item) => {
                  const savings = item.resultBlob
                    ? calcSavingsPercent(item.file.size, item.resultBlob.size)
                    : null;

                  return (
                    <li
                      key={item.id}
                      className="dk-item-enter sheet-card rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {item.previewThumb ? (
                          <img
                            src={item.previewThumb}
                            alt={`Pratinjau ${item.file.name}`}
                            width={48}
                            height={64}
                            className="w-12 h-16 object-contain rounded-lg border bg-white shrink-0"
                            style={{ borderColor: "var(--border-subtle)" }}
                          />
                        ) : (
                          <div
                            className="w-12 h-16 rounded-lg border flex items-center justify-center text-[11px] font-mono-tabular shrink-0"
                            style={{
                              borderColor: "var(--border-subtle)",
                              backgroundColor: "var(--surface-subtle)",
                              color: "var(--ink-muted)",
                            }}
                          >
                            PDF
                          </div>
                        )}

                        <div className="min-w-0 space-y-1">
                          <p
                            className="text-sm font-semibold truncate"
                            style={{ color: "var(--ink-primary)" }}
                          >
                            {item.file.name}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 font-mono-tabular text-xs">
                            <span style={{ color: "var(--ink-muted)" }}>
                              {item.pageCount} hal. · Asli:{" "}
                              {formatBytes(item.file.size)}
                            </span>
                            {item.resultBlob && (
                              <>
                                <span style={{ color: "var(--ink-muted)" }}>
                                  Hasil: {formatBytes(item.resultBlob.size)}
                                </span>
                                <span
                                  className="px-2 py-0.5 rounded font-semibold"
                                  style={{
                                    backgroundColor:
                                      savings !== null && savings > 0
                                        ? "var(--brand-secondary-soft)"
                                        : "var(--brand-accent-soft)",
                                    color:
                                      savings !== null && savings > 0
                                        ? "var(--brand-secondary-ink)"
                                        : "var(--brand-accent-ink)",
                                  }}
                                >
                                  {savings !== null && savings > 0
                                    ? `Hemat ${savings}%`
                                    : savings === 0
                                    ? "Ukuran sama"
                                    : `+${Math.abs(savings ?? 0)}%`}
                                </span>
                              </>
                            )}
                          </div>
                          {item.status === "processing" && (
                            <p
                              className="text-xs font-medium"
                              style={{ color: "var(--brand-primary-ink)" }}
                            >
                              Sedang mengompres…
                            </p>
                          )}
                          {item.status === "error" && (
                            <p
                              className="text-xs font-medium"
                              style={{ color: "var(--danger-ink)" }}
                            >
                              {item.error}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 justify-end shrink-0">
                        {item.resultBlob && item.resultName && (
                          <button
                            type="button"
                            onClick={() =>
                              downloadBlob(item.resultBlob!, item.resultName!)
                            }
                            className="btn-primary min-h-[44px] px-3.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold"
                          >
                            <DownloadIcon className="w-4 h-4" />
                            <span>Unduh</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          disabled={processing}
                          aria-label={`Hapus ${item.file.name} dari antrean`}
                          className="btn-ghost w-11 h-11 rounded-lg inline-flex items-center justify-center"
                        >
                          <TrashIcon className="w-4 h-4" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 min-w-0">
          <MobileControlSheet
            title="Tingkat Kompresi"
            summary={`${LEVEL_CONFIG[level].label} · ${items.length}/${MAX_PDF_FILES} PDF`}
          >
            <fieldset className="space-y-2.5">
              <legend className="sr-only">Pilih tingkat kompresi PDF</legend>
              {(Object.keys(LEVEL_CONFIG) as CompressionLevel[]).map((key) => {
                const option = LEVEL_CONFIG[key];
                const selected = level === key;
                return (
                  <label
                    key={key}
                    className="flex items-start gap-3 p-3.5 rounded-xl border min-h-[44px] transition-colors"
                    style={{
                      backgroundColor: selected
                        ? "var(--brand-secondary-soft)"
                        : "var(--surface-paper)",
                      borderColor: selected
                        ? "var(--brand-secondary)"
                        : "var(--border-subtle)",
                    }}
                  >
                    <input
                      type="radio"
                      name="pdf-level"
                      value={key}
                      checked={selected}
                      onChange={() => setLevel(key)}
                      className="mt-1 accent-[#2d95c9]"
                    />
                    <span className="space-y-0.5">
                      <span
                        className="block text-sm font-semibold"
                        style={{ color: "var(--ink-primary)" }}
                      >
                        {option.label}
                      </span>
                      <span
                        className="block text-xs leading-relaxed"
                        style={{ color: "var(--ink-muted)" }}
                      >
                        {option.detail}
                      </span>
                    </span>
                  </label>
                );
              })}
            </fieldset>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleCompressAll}
                disabled={items.length === 0 || processing}
                className="btn-primary w-full min-h-[48px] px-4 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold"
              >
                {processing ? (
                  <>
                    <ProcessingSpinner className="w-4 h-4" />
                    <span>Memproses PDF…</span>
                  </>
                ) : items.length > 0 ? (
                  `Kompres ${items.length} Dokumen PDF`
                ) : (
                  "Kompres PDF Sekarang"
                )}
              </button>

              {summary.doneCount > 0 && (
                <button
                  type="button"
                  onClick={downloadAllZip}
                  disabled={processing}
                  className="btn-secondary w-full min-h-[44px] px-4 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold"
                >
                  <DownloadIcon className="w-4 h-4" />
                  <span>Unduh Semua ({summary.doneCount}) sebagai ZIP</span>
                </button>
              )}

              {items.length > 0 && (
                <button
                  type="button"
                  onClick={clearAll}
                  disabled={processing}
                  className="btn-ghost w-full min-h-[44px] px-4 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold"
                >
                  <RotateIcon className="w-4 h-4" />
                  <span>Reset &amp; Kompres File Lain</span>
                </button>
              )}
            </div>
          </MobileControlSheet>
        </div>
      </fieldset>
    </div>
  );
}
