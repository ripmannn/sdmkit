"use client";

import Link from "next/link";
import { useEffect } from "react";
import { RotateIcon } from "@/components/Icons";

interface ErrorPageProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function ErrorPage({ error, reset }: ErrorPageProps) {
  useEffect(() => {
    console.error("SDMKit runtime error:", error);
  }, [error]);

  return (
    <section
      aria-labelledby="server-error-title"
      className="dk-reveal max-w-2xl mx-auto py-8 sm:py-14"
    >
      <div className="sheet-card sheet-corner rounded-2xl p-6 sm:p-9 space-y-6">
        <div className="space-y-3">
          <span
            className="font-mono-tabular inline-block px-3 py-1 rounded-full text-xs font-semibold"
            style={{
              backgroundColor: "var(--danger-bg)",
              color: "var(--danger-ink)",
              border: "1px solid var(--danger-border)",
            }}
          >
            Error 500
          </span>
          <h1
            id="server-error-title"
            className="text-2xl sm:text-3xl font-bold tracking-tight"
            style={{ color: "var(--ink-primary)" }}
          >
            Terjadi gangguan saat memproses halaman
          </h1>
          <p
            className="text-sm sm:text-base leading-relaxed"
            style={{ color: "var(--ink-muted)" }}
          >
            Ada kendala tak terduga pada sesi browser ini. File Anda tetap aman
            di perangkat dan tidak dikirim ke mana pun. Coba muat ulang halaman
            atau kembali ke beranda.
          </p>
          {error.digest && (
            <p
              className="font-mono-tabular text-xs"
              style={{ color: "var(--ink-muted)" }}
            >
              Kode referensi: {error.digest}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="btn-primary min-h-[44px] px-5 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold"
          >
            <RotateIcon className="w-4 h-4" />
            <span>Coba Muat Ulang</span>
          </button>
          <Link
            href="/"
            className="btn-ghost min-h-[44px] px-5 rounded-xl inline-flex items-center justify-center text-sm font-semibold"
          >
            Kembali ke Beranda
          </Link>
        </div>
      </div>
    </section>
  );
}
