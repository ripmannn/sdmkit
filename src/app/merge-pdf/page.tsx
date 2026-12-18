"use client";

import { PDFDocument } from "pdf-lib";
import { useEffect, useMemo, useState } from "react";
import { Dropzone } from "@/components/Dropzone";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CheckIcon,
  DownloadIcon,
  MergePdfIcon,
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
import { loadPdfDocument, renderPdfPageToDataUrl } from "@/lib/pdfClient";

interface PdfQueueEntry {
  id: string;
  file: File;
  pageCount: number;
  thumbDataUrl: string | null;
}

export default function MergePdfPage() {
  const [entries, setEntries] = useState<PdfQueueEntry[]>([]);
  const [outputName, setOutputName] = useState("sdmkit-gabungan");
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [merging, setMerging] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [mergedBlob, setMergedBlob] = useState<Blob | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);

  const addPdfFiles = async (files: File[]) => {
    setErrorMessage(null);
    setMergedBlob(null);
    const pdfFiles = files.filter(
      (file) =>
        file.type === "application/pdf" ||
        file.name.toLowerCase().endsWith(".pdf")
    );

    if (pdfFiles.length === 0) {
      setErrorMessage("Pilih minimal satu file berformat PDF (.pdf).");
      return;
    }

    setLoadingFiles(true);
    const created: PdfQueueEntry[] = [];
    const failedNames: string[] = [];

    for (const file of pdfFiles) {
      try {
        const buffer = await file.arrayBuffer();
        const pdfDoc = await loadPdfDocument(buffer);
        const pageCount = pdfDoc.numPages;
        let thumbDataUrl: string | null = null;
        try {
          const rendered = await renderPdfPageToDataUrl(pdfDoc, 1, {
            scale: 0.45,
            maxWidth: 160,
            quality: 0.72,
          });
          thumbDataUrl = rendered.dataUrl;
        } catch {
          thumbDataUrl = null;
        }
        await pdfDoc.destroy();
        created.push({
          id: `${file.name}-${file.size}-${crypto.randomUUID()}`,
          file,
          pageCount,
          thumbDataUrl,
        });
      } catch {
        failedNames.push(file.name);
      }
    }

    if (failedNames.length > 0) {
      setErrorMessage(
        `Tidak dapat membaca: ${failedNames.join(", ")}. Pastikan PDF tidak rusak atau terenkripsi.`
      );
    }

    if (created.length > 0) {
      setEntries((prev) => [...prev, ...created]);
    }
    setLoadingFiles(false);
  };

  useEffect(() => {
    const handedOff = consumePendingFiles("/merge-pdf");
    if (handedOff.length > 0) {
      void addPdfFiles(handedOff);
    }
  }, []);

  const moveEntry = (index: number, direction: -1 | 1) => {
    const nextIndex = index + direction;
    if (nextIndex < 0 || nextIndex >= entries.length) return;
    setMergedBlob(null);
    setEntries((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(nextIndex, 0, moved);
      return next;
    });
  };

  const reorderByIds = (sourceId: string, targetId: string) => {
    if (sourceId === targetId) return;
    setMergedBlob(null);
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
    setMergedBlob(null);
    setEntries((prev) => prev.filter((item) => item.id !== id));
  };

  const resetAll = () => {
    setEntries([]);
    setMergedBlob(null);
    setProgress(0);
    setProgressLabel("");
    setErrorMessage(null);
  };

  const handleMerge = async () => {
    if (entries.length < 2 || merging) return;
    setMerging(true);
    setErrorMessage(null);
    setMergedBlob(null);
    setProgress(0);

    try {
      const mergedPdf = await PDFDocument.create();

      for (let i = 0; i < entries.length; i += 1) {
        const entry = entries[i];
        setProgressLabel(
          `Menggabungkan file ${i + 1} dari ${entries.length}: ${entry.file.name}…`
        );
        const bytes = await entry.file.arrayBuffer();
        const srcDoc = await PDFDocument.load(bytes);
        const copiedPages = await mergedPdf.copyPages(
          srcDoc,
          srcDoc.getPageIndices()
        );
        copiedPages.forEach((page) => mergedPdf.addPage(page));
        setProgress(Math.round(((i + 1) / entries.length) * 100));
        await new Promise((resolve) => window.setTimeout(resolve, 0));
      }

      const finalBytes = await mergedPdf.save();
      const blob = new Blob([new Uint8Array(finalBytes)], {
        type: "application/pdf",
      });
      setMergedBlob(blob);
    } catch {
      setErrorMessage(
        "Gagal menggabungkan PDF. Pastikan tidak ada file yang terkunci kata sandi."
      );
    } finally {
      setMerging(false);
    }
  };

  const totalPages = useMemo(
    () => entries.reduce((sum, entry) => sum + entry.pageCount, 0),
    [entries]
  );

  const totalSize = useMemo(
    () => entries.reduce((sum, entry) => sum + entry.file.size, 0),
    [entries]
  );

  const warningMessage = useMemo(() => {
    const files = entries.map((e) => e.file);
    return hasOversizedFile(files)
      ? "Total atau salah satu file melebihi 50 MB. Penggabungan di ponsel dapat memakan memori browser cukup besar."
      : null;
  }, [entries]);

  const isBusy = loadingFiles || merging;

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
            <MergePdfIcon className="w-5 h-5" />
          </span>
          <h1
            className="text-xl sm:text-2xl font-bold tracking-tight"
            style={{ color: "var(--ink-primary)" }}
          >
            Merge PDF
          </h1>
        </div>
        <p className="text-sm max-w-2xl" style={{ color: "var(--ink-muted)" }}>
          Gabungkan beberapa dokumen PDF menjadi satu file utuh. Urutkan antrean
          dengan geser kartu atau tombol naik dan turun.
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
            compact={entries.length > 0}
            title={
              entries.length > 0
                ? "Tambah file PDF lain ke antrean"
                : "Tarik beberapa file PDF ke sini"
            }
            subtitle="Pilih minimal 2 file PDF untuk digabungkan."
            buttonLabel={entries.length > 0 ? "Tambah PDF" : "Pilih PDF"}
            limitNote="Batasan: minimal 2 file PDF · Disarankan maks. 50 MB per file (PDF tidak terkunci kata sandi)."
            onFilesSelected={addPdfFiles}
            warningMessage={warningMessage}
            errorMessage={errorMessage}
          />

          {loadingFiles && (
            <ProgressBar label="Membaca jumlah halaman dan pratinjau PDF…" />
          )}

          {merging && <ProgressBar value={progress} label={progressLabel} />}

          {mergedBlob && (
            <div
              role="status"
              aria-live="polite"
              className="dk-item-enter rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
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
                    {entries.length} file PDF berhasil digabungkan ({totalPages}{" "}
                    halaman).
                  </p>
                  <p className="font-mono-tabular text-xs mt-0.5">
                    Ukuran file akhir: {formatBytes(mergedBlob.size)}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    downloadBlob(
                      mergedBlob,
                      `${sanitizeBaseName(outputName)}.pdf`
                    )
                  }
                  disabled={merging}
                  className="btn-secondary min-h-[44px] px-4 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold"
                >
                  <DownloadIcon className="w-4 h-4" />
                  <span>Unduh PDF Gabungan</span>
                </button>
                <button
                  type="button"
                  onClick={resetAll}
                  disabled={merging}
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
              className="rounded-xl border border-dashed p-6 text-center text-sm"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--ink-muted)",
              }}
            >
              Belum ada PDF di antrean. Unggah minimal dua file PDF untuk mulai
              menyusun urutannya.
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2
                  className="text-sm font-semibold"
                  style={{ color: "var(--ink-primary)" }}
                >
                  Urutan Gabungan ({entries.length} file · {totalPages} halaman)
                </h2>
                <button
                  type="button"
                  onClick={resetAll}
                  disabled={merging}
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
                    className="dk-item-enter sheet-card rounded-xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 select-none"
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

                      {entry.thumbDataUrl ? (
                        <img
                          src={entry.thumbDataUrl}
                          alt={`Halaman pertama ${entry.file.name}`}
                          width={44}
                          height={58}
                          className="w-11 h-14 object-contain rounded border bg-white shrink-0"
                          style={{ borderColor: "var(--border-subtle)" }}
                        />
                      ) : (
                        <div
                          className="w-11 h-14 rounded border flex items-center justify-center text-[11px] font-mono-tabular shrink-0"
                          style={{
                            borderColor: "var(--border-subtle)",
                            backgroundColor: "var(--surface-subtle)",
                            color: "var(--ink-muted)",
                          }}
                        >
                          PDF
                        </div>
                      )}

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
                          {entry.pageCount} halaman ·{" "}
                          {formatBytes(entry.file.size)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 justify-end shrink-0">
                      <button
                        type="button"
                        onClick={() => moveEntry(idx, -1)}
                        disabled={idx === 0 || merging}
                        aria-label={`Pindahkan ${entry.file.name} ke atas`}
                        className="btn-ghost w-11 h-11 rounded-lg inline-flex items-center justify-center"
                      >
                        <ArrowUpIcon className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveEntry(idx, 1)}
                        disabled={idx === entries.length - 1 || merging}
                        aria-label={`Pindahkan ${entry.file.name} ke bawah`}
                        className="btn-ghost w-11 h-11 rounded-lg inline-flex items-center justify-center"
                      >
                        <ArrowDownIcon className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeEntry(entry.id)}
                        disabled={merging}
                        aria-label={`Hapus ${entry.file.name} dari antrean`}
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
            title="Ringkasan Gabungan"
            summary={`${entries.length} file, ${totalPages} halaman`}
          >
            <div
              className="rounded-lg p-3.5 space-y-1.5 font-mono-tabular text-xs"
              style={{ backgroundColor: "var(--surface-subtle)" }}
            >
              <div className="flex justify-between">
                <span style={{ color: "var(--ink-muted)" }}>Jumlah file</span>
                <span
                  className="font-semibold"
                  style={{ color: "var(--ink-primary)" }}
                >
                  {entries.length}
                </span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: "var(--ink-muted)" }}>Total halaman</span>
                <span
                  className="font-semibold"
                  style={{ color: "var(--ink-primary)" }}
                >
                  {totalPages}
                </span>
              </div>
              <div className="flex justify-between">
                <span style={{ color: "var(--ink-muted)" }}>Ukuran input</span>
                <span
                  className="font-semibold"
                  style={{ color: "var(--ink-primary)" }}
                >
                  {formatBytes(totalSize)}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="merge-filename"
                className="block text-sm font-medium"
                style={{ color: "var(--ink-primary)" }}
              >
                Nama file hasil
              </label>
              <input
                id="merge-filename"
                name="outputName"
                type="text"
                autoComplete="off"
                value={outputName}
                onChange={(event) => setOutputName(event.target.value)}
                placeholder="sdmkit-gabungan…"
                className="w-full min-h-[44px] px-3 rounded-lg border text-sm"
                style={{
                  backgroundColor: "var(--surface-paper)",
                  borderColor: "var(--border-strong)",
                  color: "var(--ink-primary)",
                }}
              />
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleMerge}
                disabled={entries.length < 2 || merging}
                className="btn-primary w-full min-h-[48px] px-4 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold"
              >
                {merging ? (
                  <>
                    <ProcessingSpinner className="w-4 h-4" />
                    <span>Menggabungkan PDF…</span>
                  </>
                ) : entries.length < 2 ? (
                  "Tambah Minimal 2 PDF"
                ) : (
                  `Gabungkan ${entries.length} PDF`
                )}
              </button>

              {entries.length > 0 && (
                <button
                  type="button"
                  onClick={resetAll}
                  disabled={merging}
                  className="btn-ghost w-full min-h-[44px] px-4 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold"
                >
                  <RotateIcon className="w-4 h-4" />
                  <span>Reset &amp; Gabung PDF Lain</span>
                </button>
              )}
            </div>
          </MobileControlSheet>
        </div>
      </fieldset>
    </div>
  );
}
