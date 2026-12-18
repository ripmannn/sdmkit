"use client";

import { useEffect } from "react";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ error, reset }: GlobalErrorProps) {
  useEffect(() => {
    console.error("SDMKit fatal error:", error);
  }, [error]);

  return (
    <html lang="id">
      <head>
        <title>500 Gangguan Sistem | SDMKit</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </head>
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
          backgroundColor: "#f8fafc",
          color: "#0f172a",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <main
          style={{
            width: "100%",
            maxWidth: "36rem",
            backgroundColor: "#ffffff",
            border: "1px solid #e2e8f0",
            borderRadius: "16px",
            padding: "32px",
            boxShadow: "0 8px 24px -12px rgba(15, 23, 42, 0.14)",
          }}
        >
          <p
            style={{
              display: "inline-block",
              margin: "0 0 12px 0",
              padding: "4px 12px",
              borderRadius: "9999px",
              fontSize: "12px",
              fontWeight: 600,
              backgroundColor: "#fef2f2",
              color: "#991b1b",
              border: "1px solid #fecaca",
            }}
          >
            Error 500
          </p>
          <h1
            style={{
              margin: "0 0 10px 0",
              fontSize: "24px",
              lineHeight: 1.25,
            }}
          >
            Aplikasi mengalami gangguan sistem
          </h1>
          <p
            style={{
              margin: "0 0 24px 0",
              fontSize: "15px",
              lineHeight: 1.6,
              color: "#475569",
            }}
          >
            Muat ulang halaman untuk melanjutkan. Seluruh dokumen Anda tetap
            berada lokal di perangkat Anda.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "12px" }}>
            <button
              type="button"
              onClick={reset}
              style={{
                minHeight: "44px",
                padding: "0 20px",
                borderRadius: "12px",
                border: "none",
                backgroundColor: "#1b6f9c",
                color: "#ffffff",
                fontSize: "14px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Muat Ulang Halaman
            </button>
            <a
              href="/"
              style={{
                minHeight: "44px",
                padding: "0 20px",
                borderRadius: "12px",
                border: "1px solid #cbd5e1",
                backgroundColor: "#ffffff",
                color: "#0f172a",
                fontSize: "14px",
                fontWeight: 600,
                textDecoration: "none",
                display: "inline-flex",
                alignItems: "center",
              }}
            >
              Kembali ke Beranda
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
