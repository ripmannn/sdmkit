import type { Metadata } from "next";
import Link from "next/link";

const TOOL_LINKS = [
  { href: "/compress-image", label: "Kompres Foto" },
  { href: "/compress-pdf", label: "Kompres PDF" },
  { href: "/merge-pdf", label: "Merge PDF" },
  { href: "/split-pdf", label: "Split PDF" },
  { href: "/edit-pdf", label: "Edit PDF" },
  { href: "/image-to-pdf", label: "Gambar ke PDF" },
];

export const metadata: Metadata = {
  title: "404 Halaman Tidak Ditemukan",
  description: "Halaman yang Anda cari tidak tersedia di SDMKit.",
};

export default function NotFoundPage() {
  return (
    <section
      aria-labelledby="not-found-title"
      className="dk-reveal max-w-2xl mx-auto py-8 sm:py-14"
    >
      <div className="sheet-card sheet-corner rounded-2xl p-6 sm:p-9 space-y-6">
        <div className="space-y-3">
          <span
            className="font-mono-tabular inline-block px-3 py-1 rounded-full text-xs font-semibold"
            style={{
              backgroundColor: "var(--brand-accent-soft)",
              color: "var(--brand-accent-ink)",
            }}
          >
            Error 404
          </span>
          <h1
            id="not-found-title"
            className="text-2xl sm:text-3xl font-bold tracking-tight"
            style={{ color: "var(--ink-primary)" }}
          >
            Halaman tidak ditemukan
          </h1>
          <p
            className="text-sm sm:text-base leading-relaxed"
            style={{ color: "var(--ink-muted)" }}
          >
            Alamat yang Anda buka tidak tersedia atau tautannya sudah berubah.
            Kembali ke beranda atau pilih salah satu alat SDMKit di bawah ini.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/"
            className="btn-primary min-h-[44px] px-5 rounded-xl inline-flex items-center justify-center text-sm font-semibold"
          >
            Kembali ke Beranda
          </Link>
        </div>

        <div
          className="pt-5 border-t space-y-3"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <p
            className="text-xs font-semibold uppercase tracking-wide"
            style={{ color: "var(--ink-muted)" }}
          >
            Alat yang tersedia
          </p>
          <div className="flex flex-wrap gap-2">
            {TOOL_LINKS.map((tool) => (
              <Link
                key={tool.href}
                href={tool.href}
                className="btn-ghost min-h-[44px] px-3.5 rounded-xl inline-flex items-center text-xs sm:text-sm font-medium"
              >
                {tool.label}
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
