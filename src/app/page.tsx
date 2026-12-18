"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Dropzone } from "@/components/Dropzone";
import {
  CompressImageIcon,
  CompressPdfIcon,
  EditPdfIcon,
  ImageToPdfIcon,
  MergePdfIcon,
  ShieldLocalIcon,
  SplitPdfIcon,
} from "@/components/Icons";
import { formatBytes, hasOversizedFile, totalBytes } from "@/lib/format";
import { setPendingFiles } from "@/lib/handoffStore";

export default function HomePage() {
  const router = useRouter();
  const [stagedPdfs, setStagedPdfs] = useState<File[]>([]);
  const [stagedImages, setStagedImages] = useState<File[]>([]);
  const [dropError, setDropError] = useState<string | null>(null);
  const [navigating, setNavigating] = useState(false);

  const handleSmartDrop = (files: File[]) => {
    if (navigating) return;
    setDropError(null);
    setStagedPdfs([]);
    setStagedImages([]);

    const images = files.filter((file) =>
      ["image/jpeg", "image/png", "image/webp"].includes(file.type)
    );
    const pdfs = files.filter(
      (file) =>
        file.type === "application/pdf" ||
        file.name.toLowerCase().endsWith(".pdf")
    );

    if (images.length > 0 && pdfs.length > 0) {
      setDropError(
        "File gambar dan PDF tercampur. Tarik gambar saja atau PDF saja."
      );
      return;
    }

    if (images.length > 0) {
      setStagedImages(images);
      return;
    }

    if (pdfs.length > 0) {
      setStagedPdfs(pdfs);
      return;
    }

    setDropError(
      "Format file tidak didukung. Gunakan JPG, PNG, WebP, atau PDF."
    );
  };

  const openToolWith = (href: string, files: File[]) => {
    if (navigating) return;
    setNavigating(true);
    setPendingFiles(href, files);
    router.push(href);
  };

  const stagedAll = stagedPdfs.length > 0 ? stagedPdfs : stagedImages;

  return (
    <div className="space-y-10 sm:space-y-14">
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        <div className="lg:col-span-5 space-y-4 pt-1">
          <h1
            className="text-[clamp(1.75rem,3.2vw,2.5rem)] font-bold leading-[1.15] tracking-tight"
            style={{ color: "var(--ink-primary)" }}
          >
            Olah foto dan PDF langsung di browser Anda.
          </h1>
          <p
            className="text-sm sm:text-base leading-relaxed max-w-prose"
            style={{ color: "var(--ink-muted)" }}
          >
            Kompres gambar dan PDF, ubah foto ke PDF, gabungkan dokumen,
            pisahkan halaman, serta edit teks dan tanda tangan. Seluruh proses
            berjalan lokal tanpa akun dan tanpa unggah ke server.
          </p>

          <div
            className="rounded-lg border px-4 py-3 flex items-start gap-3 text-xs sm:text-sm"
            style={{
              backgroundColor: "var(--brand-secondary-soft)",
              borderColor: "var(--brand-secondary)",
              color: "var(--brand-secondary-ink)",
            }}
          >
            <ShieldLocalIcon className="w-4 h-4 shrink-0 mt-0.5" />
            <p>
              Aman untuk dokumen sensitif seperti KTP, surat dinas, kontrak,
              atau invoice karena berkas tidak pernah keluar dari browser.
            </p>
          </div>
        </div>

        <fieldset
          disabled={navigating}
          aria-busy={navigating}
          className="border-0 p-0 m-0 min-w-0 lg:col-span-7 space-y-4"
        >
          <Dropzone
            accept="image/jpeg,image/png,image/webp,application/pdf,.pdf"
            multiple
            disabled={navigating}
            compact={stagedAll.length > 0}
            title="Tarik gambar atau PDF ke sini untuk langsung mulai"
            subtitle="Mendukung JPG, PNG, WebP (kompres atau ubah ke PDF) dan file PDF."
            buttonLabel="Pilih File dari Perangkat"
            limitNote="Batasan: disarankan maks. 50 MB per file · Tanpa batas kuota, kecepatan mengikuti RAM perangkat."
            onFilesSelected={handleSmartDrop}
            errorMessage={dropError}
            warningMessage={
              stagedAll.length > 0 && hasOversizedFile(stagedAll)
                ? "Ada file di atas 50 MB. Proses di perangkat mobile bisa terasa lebih lambat karena batas memori browser."
                : null
            }
          />

          {stagedImages.length > 0 && (
            <div
              className="dk-item-enter sheet-card rounded-2xl p-4 sm:p-5 space-y-3"
              aria-live="polite"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p
                    className="text-sm font-semibold truncate"
                    style={{ color: "var(--ink-primary)" }}
                  >
                    {stagedImages.length === 1
                      ? stagedImages[0].name
                      : `${stagedImages.length} file gambar siap diproses`}
                  </p>
                  <p
                    className="font-mono-tabular text-xs"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    Total {formatBytes(totalBytes(stagedImages))}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStagedImages([])}
                  className="btn-ghost min-h-[44px] px-3 rounded-lg text-xs font-medium"
                >
                  Batalkan
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => openToolWith("/compress-image", stagedImages)}
                  className="btn-secondary min-h-[44px] px-4 rounded-xl text-sm font-semibold"
                >
                  Kompres Foto
                </button>
                <button
                  type="button"
                  onClick={() => openToolWith("/image-to-pdf", stagedImages)}
                  className="btn-primary min-h-[44px] px-4 rounded-xl text-sm font-semibold"
                >
                  Ubah ke PDF
                </button>
              </div>
            </div>
          )}

          {stagedPdfs.length > 0 && (
            <div
              className="dk-item-enter sheet-card rounded-2xl p-4 sm:p-5 space-y-3"
              aria-live="polite"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p
                    className="text-sm font-semibold truncate"
                    style={{ color: "var(--ink-primary)" }}
                  >
                    {stagedPdfs.length === 1
                      ? stagedPdfs[0].name
                      : `${stagedPdfs.length} file PDF siap diproses`}
                  </p>
                  <p
                    className="font-mono-tabular text-xs"
                    style={{ color: "var(--ink-muted)" }}
                  >
                    Total {formatBytes(totalBytes(stagedPdfs))}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStagedPdfs([])}
                  className="btn-ghost min-h-[44px] px-3 rounded-lg text-xs font-medium"
                >
                  Batalkan
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={() => openToolWith("/compress-pdf", stagedPdfs)}
                  className="btn-secondary min-h-[44px] px-3 rounded-xl text-xs sm:text-sm font-semibold"
                >
                  Kompres PDF
                </button>
                <button
                  type="button"
                  onClick={() => openToolWith("/merge-pdf", stagedPdfs)}
                  className="btn-primary min-h-[44px] px-3 rounded-xl text-xs sm:text-sm font-semibold"
                >
                  Merge PDF
                </button>
                <button
                  type="button"
                  onClick={() => openToolWith("/split-pdf", stagedPdfs)}
                  className="btn-primary min-h-[44px] px-3 rounded-xl text-xs sm:text-sm font-semibold"
                >
                  Split PDF
                </button>
                <button
                  type="button"
                  onClick={() => openToolWith("/edit-pdf", stagedPdfs)}
                  className="btn-accent min-h-[44px] px-3 rounded-xl text-xs sm:text-sm font-semibold"
                >
                  Edit PDF
                </button>
              </div>
            </div>
          )}
        </fieldset>
      </section>

      <section aria-labelledby="daftar-alat-heading" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <h2
            id="daftar-alat-heading"
            className="text-lg sm:text-xl font-bold tracking-tight"
            style={{ color: "var(--ink-primary)" }}
          >
            Pilih alat yang dibutuhkan
          </h2>
          <p className="text-xs sm:text-sm" style={{ color: "var(--ink-muted)" }}>
            Enam alat utama tanpa akun dan tanpa batas kuota.
          </p>
        </div>

        {/* Two flagship workspaces */}
        <div className="dk-reveal-delay-1 grid grid-cols-1 md:grid-cols-2 gap-4">
          <Link
            href="/compress-image"
            className="sheet-card sheet-interactive sheet-corner group rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5 hover:border-[var(--brand-secondary)]"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span
                  className="w-11 h-11 rounded-lg flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: "var(--brand-secondary-soft)",
                    color: "var(--brand-secondary-ink)",
                  }}
                >
                  <CompressImageIcon className="w-5 h-5" />
                </span>
                <span
                  className="font-mono-tabular text-xs font-medium px-2.5 py-1 rounded"
                  style={{
                    backgroundColor: "var(--surface-subtle)",
                    color: "var(--ink-muted)",
                  }}
                >
                  JPG / PNG / WebP
                </span>
              </div>
              <div className="space-y-1.5">
                <h3
                  className="text-base sm:text-lg font-bold"
                  style={{ color: "var(--ink-primary)" }}
                >
                  Kompres Foto
                </h3>
                <p
                  className="text-sm leading-relaxed"
                  style={{ color: "var(--ink-muted)" }}
                >
                  Perkecil banyak gambar sekaligus, atur kualitas 10% sampai
                  100%, ubah dimensi maksimal, konversi format ke WebP atau JPG,
                  lalu unduh satuan atau dalam satu arsip ZIP.
                </p>
              </div>
            </div>
            <span
              className="inline-flex items-center text-sm font-semibold group-hover:underline underline-offset-4"
              style={{ color: "var(--brand-secondary-ink)" }}
            >
              Buka Kompres Foto
            </span>
          </Link>

          <Link
            href="/edit-pdf"
            className="sheet-card sheet-interactive sheet-corner group rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-5 hover:border-[var(--brand-accent)]"
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <span
                  className="w-11 h-11 rounded-lg flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: "var(--brand-accent-soft)",
                    color: "var(--brand-accent-ink)",
                  }}
                >
                  <EditPdfIcon className="w-5 h-5" />
                </span>
                <span
                  className="font-mono-tabular text-xs font-medium px-2.5 py-1 rounded"
                  style={{
                    backgroundColor: "var(--surface-subtle)",
                    color: "var(--ink-muted)",
                  }}
                >
                  Kanvas PDF
                </span>
              </div>
              <div className="space-y-1.5">
                <h3
                  className="text-base sm:text-lg font-bold"
                  style={{ color: "var(--ink-primary)" }}
                >
                  Edit PDF & Download
                </h3>
                <p
                  className="text-sm leading-relaxed"
                  style={{ color: "var(--ink-muted)" }}
                >
                  Klik teks asli di dalam PDF untuk mengubah isinya, atur jenis
                  font, bold, italic, underline, tambahkan tanda tangan, gambar
                  PNG, coretan, stabilo, kotak, garis, putar, atau urutkan ulang
                  halaman.
                </p>
              </div>
            </div>
            <span
              className="inline-flex items-center text-sm font-semibold group-hover:underline underline-offset-4"
              style={{ color: "var(--brand-accent-ink)" }}
            >
              Buka Editor PDF
            </span>
          </Link>
        </div>

        {/* Four balanced PDF utility cards */}
        <div className="dk-reveal-delay-2 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Link
            href="/image-to-pdf"
            className="sheet-card sheet-interactive group rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-[var(--brand-primary)]"
          >
            <div className="space-y-2.5">
              <span
                className="w-10 h-10 rounded-lg flex items-center justify-center"
                style={{
                  backgroundColor: "var(--brand-primary-soft)",
                  color: "var(--brand-primary-ink)",
                }}
              >
                <ImageToPdfIcon className="w-5 h-5" />
              </span>
              <h3
                className="text-base font-bold"
                style={{ color: "var(--ink-primary)" }}
              >
                Gambar ke PDF
              </h3>
              <p className="text-sm leading-relaxed" style={{ color: "var(--ink-muted)" }}>
                Satukan foto JPG, PNG, atau WebP ke kertas A4, F4, atau Letter
                lengkap dengan atur urutan dan margin.
              </p>
            </div>
            <span
              className="text-sm font-semibold group-hover:underline underline-offset-4"
              style={{ color: "var(--brand-primary-ink)" }}
            >
              Buka Gambar ke PDF
            </span>
          </Link>

          <Link
            href="/compress-pdf"
            className="sheet-card sheet-interactive group rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-[var(--brand-secondary)]"
          >
            <div className="space-y-2.5">
              <span
                className="w-10 h-10 rounded-lg flex items-center justify-center"
                style={{
                  backgroundColor: "var(--brand-secondary-soft)",
                  color: "var(--brand-secondary-ink)",
                }}
              >
                <CompressPdfIcon className="w-5 h-5" />
              </span>
              <h3
                className="text-base font-bold"
                style={{ color: "var(--ink-primary)" }}
              >
                Kompres PDF
              </h3>
              <p className="text-sm leading-relaxed" style={{ color: "var(--ink-muted)" }}>
                Kompres hingga 10 file PDF sekaligus lalu unduh satuan atau
                dalam satu arsip ZIP.
              </p>
            </div>
            <span
              className="text-sm font-semibold group-hover:underline underline-offset-4"
              style={{ color: "var(--brand-secondary-ink)" }}
            >
              Buka Kompres PDF
            </span>
          </Link>

          <Link
            href="/merge-pdf"
            className="sheet-card sheet-interactive group rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-[var(--brand-primary)]"
          >
            <div className="space-y-2.5">
              <span
                className="w-10 h-10 rounded-lg flex items-center justify-center"
                style={{
                  backgroundColor: "var(--brand-primary-soft)",
                  color: "var(--brand-primary-ink)",
                }}
              >
                <MergePdfIcon className="w-5 h-5" />
              </span>
              <h3
                className="text-base font-bold"
                style={{ color: "var(--ink-primary)" }}
              >
                Merge PDF
              </h3>
              <p className="text-sm leading-relaxed" style={{ color: "var(--ink-muted)" }}>
                Satukan beberapa file PDF menjadi satu dokumen utuh beserta
                pratinjau halaman pertama.
              </p>
            </div>
            <span
              className="text-sm font-semibold group-hover:underline underline-offset-4"
              style={{ color: "var(--brand-primary-ink)" }}
            >
              Buka Merge PDF
            </span>
          </Link>

          <Link
            href="/split-pdf"
            className="sheet-card sheet-interactive group rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-[var(--brand-primary)]"
          >
            <div className="space-y-2.5">
              <span
                className="w-10 h-10 rounded-lg flex items-center justify-center"
                style={{
                  backgroundColor: "var(--brand-primary-soft)",
                  color: "var(--brand-primary-ink)",
                }}
              >
                <SplitPdfIcon className="w-5 h-5" />
              </span>
              <h3
                className="text-base font-bold"
                style={{ color: "var(--ink-primary)" }}
              >
                Split PDF
              </h3>
              <p className="text-sm leading-relaxed" style={{ color: "var(--ink-muted)" }}>
                Ekstrak rentang halaman tertentu atau pecah seluruh halaman ke
                arsip ZIP lewat pratinjau grid.
              </p>
            </div>
            <span
              className="text-sm font-semibold group-hover:underline underline-offset-4"
              style={{ color: "var(--brand-primary-ink)" }}
            >
              Buka Split PDF
            </span>
          </Link>
        </div>
      </section>
    </div>
  );
}
