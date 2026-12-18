"use client";

import imageCompression from "browser-image-compression";
import JSZip from "jszip";
import { useEffect, useMemo, useRef, useState } from "react";
import { Dropzone } from "@/components/Dropzone";
import {
  CheckIcon,
  CompressImageIcon,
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

type OutputFormat = "original" | "image/webp" | "image/jpeg" | "image/png";

interface ImageQueueItem {
  id: string;
  file: File;
  previewUrl: string;
  compressedBlob: Blob | null;
  compressedName: string | null;
  status: "idle" | "processing" | "done" | "error";
  error?: string;
}

const SUPPORTED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function getExtensionForMime(mime: string, fallbackName: string): string {
  if (mime === "image/webp") return "webp";
  if (mime === "image/jpeg") return "jpg";
  if (mime === "image/png") return "png";
  const ext = fallbackName.split(".").pop()?.toLowerCase();
  return ext && ["jpg", "jpeg", "png", "webp"].includes(ext) ? ext : "jpg";
}

export default function CompressImagePage() {
  const [items, setItems] = useState<ImageQueueItem[]>([]);
  const [quality, setQuality] = useState(75);
  const [maxDimension, setMaxDimension] = useState<string>("");
  const [outputFormat, setOutputFormat] = useState<OutputFormat>("original");
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const previewUrlsRef = useRef<Set<string>>(new Set());

  const addFiles = (incoming: File[]) => {
    setErrorMessage(null);
    setStatusNotice(null);
    const valid: File[] = [];
    const rejected: string[] = [];

    for (const file of incoming) {
      if (SUPPORTED_IMAGE_TYPES.has(file.type)) {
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

    const created: ImageQueueItem[] = valid.map((file) => {
      const previewUrl = URL.createObjectURL(file);
      previewUrlsRef.current.add(previewUrl);
      return {
        id: `${file.name}-${file.size}-${crypto.randomUUID()}`,
        file,
        previewUrl,
        compressedBlob: null,
        compressedName: null,
        status: "idle",
      };
    });

    setItems((prev) => [...prev, ...created]);
  };

  useEffect(() => {
    const handedOff = consumePendingFiles("/compress-image");
    if (handedOff.length > 0) {
      addFiles(handedOff);
    }
    const urls = previewUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const removeItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
        previewUrlsRef.current.delete(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  const clearAll = () => {
    items.forEach((item) => {
      URL.revokeObjectURL(item.previewUrl);
      previewUrlsRef.current.delete(item.previewUrl);
    });
    setItems([]);
    setProgress(0);
    setProgressLabel("");
    setErrorMessage(null);
    setStatusNotice(null);
  };

  const compressAll = async () => {
    if (items.length === 0 || processing) return;
    setProcessing(true);
    setErrorMessage(null);
    setStatusNotice(null);
    setProgress(0);

    const parsedMaxDim = Number.parseInt(maxDimension, 10);
    const maxWidthOrHeight =
      Number.isFinite(parsedMaxDim) && parsedMaxDim >= 64
        ? parsedMaxDim
        : undefined;

    let completedCount = 0;

    for (let i = 0; i < items.length; i += 1) {
      const current = items[i];
      setProgressLabel(
        `Mengompres gambar ${i + 1} dari ${items.length}: ${current.file.name}…`
      );

      setItems((prev) =>
        prev.map((item) =>
          item.id === current.id
            ? { ...item, status: "processing", error: undefined }
            : item
        )
      );

      try {
        const targetMime =
          outputFormat === "original" ? current.file.type : outputFormat;
        const compressed = await imageCompression(current.file, {
          initialQuality: quality / 100,
          maxWidthOrHeight,
          fileType: targetMime,
          useWebWorker: true,
          alwaysKeepResolution: !maxWidthOrHeight,
        });

        const ext = getExtensionForMime(compressed.type || targetMime, current.file.name);
        const outName = `${sanitizeBaseName(current.file.name)}-kompres.${ext}`;

        setItems((prev) =>
          prev.map((item) =>
            item.id === current.id
              ? {
                  ...item,
                  compressedBlob: compressed,
                  compressedName: outName,
                  status: "done",
                }
              : item
          )
        );
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : "Gagal mengompres file ini di browser.";
        setItems((prev) =>
          prev.map((item) =>
            item.id === current.id
              ? { ...item, status: "error", error: msg }
              : item
          )
        );
      }

      completedCount += 1;
      setProgress(Math.round((completedCount / items.length) * 100));
    }

    setProcessing(false);
    setStatusNotice(`Selesai memproses ${items.length} gambar.`);
  };

  const downloadZip = async () => {
    const ready = items.filter((item) => item.compressedBlob && item.compressedName);
    if (ready.length === 0) return;

    const zip = new JSZip();
    const usedNames = new Set<string>();

    for (const item of ready) {
      let name = item.compressedName!;
      if (usedNames.has(name)) {
        const dotIndex = name.lastIndexOf(".");
        const stem = dotIndex > -1 ? name.slice(0, dotIndex) : name;
        const ext = dotIndex > -1 ? name.slice(dotIndex) : "";
        let suffix = 2;
        while (usedNames.has(`${stem}-${suffix}${ext}`)) suffix += 1;
        name = `${stem}-${suffix}${ext}`;
      }
      usedNames.add(name);
      zip.file(name, item.compressedBlob!);
    }

    const zipBlob = await zip.generateAsync({ type: "blob" });
    downloadBlob(zipBlob, "sdmkit-gambar-kompres.zip");
  };

  const summary = useMemo(() => {
    const doneItems = items.filter((item) => item.compressedBlob);
    const totalBefore = doneItems.reduce((sum, item) => sum + item.file.size, 0);
    const totalAfter = doneItems.reduce(
      (sum, item) => sum + (item.compressedBlob?.size ?? 0),
      0
    );
    return {
      doneCount: doneItems.length,
      totalBefore,
      totalAfter,
      savings: calcSavingsPercent(totalBefore, totalAfter),
    };
  }, [items]);

  const warningMessage = useMemo(() => {
    const files = items.map((item) => item.file);
    return hasOversizedFile(files)
      ? "Salah satu gambar melebihi 50 MB. Proses batch di perangkat mobile bisa memakai RAM cukup tinggi."
      : null;
  }, [items]);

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
            <CompressImageIcon className="w-5 h-5" />
          </span>
          <h1
            className="text-xl sm:text-2xl font-bold tracking-tight"
            style={{ color: "var(--ink-primary)" }}
          >
            Kompres Foto
          </h1>
        </div>
        <p className="text-sm max-w-2xl" style={{ color: "var(--ink-muted)" }}>
          Kompres banyak gambar JPG, PNG, atau WebP sekaligus menggunakan Web
          Worker browser tanpa mengunggah ke server.
        </p>
      </header>

      <fieldset
        disabled={processing}
        aria-busy={processing}
        className="border-0 p-0 m-0 min-w-0 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"
      >
        <div className="lg:col-span-8 space-y-4 min-w-0">
          <Dropzone
            accept="image/jpeg,image/png,image/webp"
            multiple
            disabled={processing}
            compact={items.length > 0}
            title={
              items.length > 0
                ? "Tambah gambar lain ke antrean"
                : "Tarik foto ke sini atau pilih dari perangkat"
            }
            subtitle="Format JPG, JPEG, PNG, dan WebP. Bisa pilih banyak file sekaligus."
            buttonLabel={items.length > 0 ? "Tambah Foto" : "Pilih Foto"}
            limitNote="Batasan: format JPG/PNG/WebP · Disarankan maks. 50 MB per foto (tanpa batas jumlah file, mengikuti RAM browser)."
            onFilesSelected={addFiles}
            warningMessage={warningMessage}
            errorMessage={errorMessage}
          />

          {processing && <ProgressBar value={progress} label={progressLabel} />}

          {statusNotice && summary.doneCount > 0 && (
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
                  <p className="font-semibold">{statusNotice}</p>
                  <p className="font-mono-tabular text-xs mt-0.5">
                    {formatBytes(summary.totalBefore)} menjadi{" "}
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
                  onClick={downloadZip}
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
              className="rounded-xl border border-dashed p-6 text-center text-sm"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--ink-muted)",
              }}
            >
              Belum ada foto di antrean. Pilih satu atau beberapa foto di atas
              untuk mulai mengatur kualitas kompresi.
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2
                  className="text-sm font-semibold"
                  style={{ color: "var(--ink-primary)" }}
                >
                  Antrean Foto ({items.length})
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
                  const savings = item.compressedBlob
                    ? calcSavingsPercent(item.file.size, item.compressedBlob.size)
                    : null;

                  return (
                    <li
                      key={item.id}
                      className="dk-item-enter sheet-card rounded-xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={item.previewUrl}
                          alt={`Pratinjau ${item.file.name}`}
                          width={56}
                          height={56}
                          className="w-14 h-14 rounded-lg object-cover border shrink-0"
                          style={{ borderColor: "var(--border-subtle)" }}
                        />
                        <div className="min-w-0 space-y-1">
                          <p
                            className="text-sm font-semibold truncate"
                            style={{ color: "var(--ink-primary)" }}
                          >
                            {item.file.name}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 font-mono-tabular text-xs">
                            <span style={{ color: "var(--ink-muted)" }}>
                              Asli: {formatBytes(item.file.size)}
                            </span>
                            {item.compressedBlob && (
                              <>
                                <span style={{ color: "var(--ink-muted)" }}>
                                  Hasil: {formatBytes(item.compressedBlob.size)}
                                </span>
                                <span
                                  className="px-2 py-0.5 rounded font-semibold"
                                  style={{
                                    backgroundColor:
                                      savings !== null && savings >= 0
                                        ? "var(--brand-secondary-soft)"
                                        : "var(--brand-accent-soft)",
                                    color:
                                      savings !== null && savings >= 0
                                        ? "var(--brand-secondary-ink)"
                                        : "var(--brand-accent-ink)",
                                  }}
                                >
                                  {savings !== null && savings >= 0
                                    ? `Hemat ${savings}%`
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

                      <div className="flex items-center gap-2 shrink-0 justify-end">
                        {item.compressedBlob && item.compressedName && (
                          <button
                            type="button"
                            onClick={() =>
                              downloadBlob(
                                item.compressedBlob!,
                                item.compressedName!
                              )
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
            title="Pengaturan Kompresi"
            summary={`Kualitas ${quality}%, format ${
              outputFormat === "original"
                ? "asli"
                : outputFormat.replace("image/", "").toUpperCase()
            }`}
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="img-quality"
                  className="text-sm font-medium"
                  style={{ color: "var(--ink-primary)" }}
                >
                  Kualitas gambar
                </label>
                <span
                  className="font-mono-tabular text-sm font-semibold"
                  style={{ color: "var(--brand-primary-ink)" }}
                >
                  {quality}%
                </span>
              </div>
              <input
                id="img-quality"
                name="quality"
                type="range"
                min={10}
                max={100}
                step={5}
                value={quality}
                onChange={(event) => setQuality(Number(event.target.value))}
                className="w-full accent-[#2d95c9] min-h-[44px]"
              />
              <div
                className="flex justify-between text-xs"
                style={{ color: "var(--ink-muted)" }}
              >
                <span>10% (Kecil)</span>
                <span>100% (Tajam)</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="img-format"
                className="block text-sm font-medium"
                style={{ color: "var(--ink-primary)" }}
              >
                Format output
              </label>
              <select
                id="img-format"
                name="outputFormat"
                value={outputFormat}
                onChange={(event) =>
                  setOutputFormat(event.target.value as OutputFormat)
                }
                className="w-full min-h-[44px] px-3 rounded-lg border text-sm"
                style={{ borderColor: "var(--border-strong)" }}
              >
                <option value="original">Pertahankan format asli</option>
                <option value="image/webp">WebP (paling hemat ukuran)</option>
                <option value="image/jpeg">JPG (kompatibel luas)</option>
                <option value="image/png">PNG (tanpa artefak JPEG)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="img-max-dim"
                className="block text-sm font-medium"
                style={{ color: "var(--ink-primary)" }}
              >
                Batas lebar/tinggi maks (px, opsional)
              </label>
              <input
                id="img-max-dim"
                name="maxDimension"
                type="number"
                inputMode="numeric"
                min={64}
                max={8000}
                placeholder="Biarkan kosong untuk ukuran asli…"
                value={maxDimension}
                onChange={(event) => setMaxDimension(event.target.value)}
                autoComplete="off"
                className="w-full min-h-[44px] px-3 rounded-lg border text-sm"
                style={{
                  backgroundColor: "var(--surface-paper)",
                  borderColor: "var(--border-strong)",
                  color: "var(--ink-primary)",
                }}
              />
              <div className="flex flex-wrap gap-1.5 pt-1">
                {[
                  { label: "Asli", value: "" },
                  { label: "1920 px", value: "1920" },
                  { label: "1280 px", value: "1280" },
                  { label: "800 px", value: "800" },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setMaxDimension(preset.value)}
                    className="btn-ghost min-h-[44px] px-3 rounded-md text-xs font-medium"
                    style={{
                      borderColor:
                        maxDimension === preset.value
                          ? "var(--brand-primary)"
                          : "var(--border-strong)",
                      backgroundColor:
                        maxDimension === preset.value
                          ? "var(--brand-primary-soft)"
                          : "var(--surface-paper)",
                    }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 space-y-2.5">
              <button
                type="button"
                onClick={compressAll}
                disabled={items.length === 0 || processing}
                className="btn-primary w-full min-h-[48px] px-4 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold"
              >
                {processing ? (
                  <>
                    <ProcessingSpinner className="w-4 h-4" />
                    <span>Sedang Mengompres…</span>
                  </>
                ) : (
                  `Kompres ${items.length > 0 ? `${items.length} Foto` : "Foto"}`
                )}
              </button>

              {summary.doneCount > 1 && (
                <button
                  type="button"
                  onClick={downloadZip}
                  disabled={processing}
                  className="btn-secondary w-full min-h-[44px] px-4 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold"
                >
                  <DownloadIcon className="w-4 h-4" />
                  <span>Unduh Semua sebagai ZIP</span>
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
                  <span>Reset &amp; Kompres Foto Lain</span>
                </button>
              )}
            </div>
          </MobileControlSheet>
        </div>
      </fieldset>
    </div>
  );
}
