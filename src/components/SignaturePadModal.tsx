"use client";

import { useEffect, useRef, useState } from "react";
import { CloseIcon } from "./Icons";

interface SignaturePadModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (pngDataUrl: string) => void;
}

export function SignaturePadModal({
  open,
  onClose,
  onSave,
}: SignaturePadModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [hasInk, setHasInk] = useState(false);
  const [inkColor, setInkColor] = useState("#0f172a");

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    setHasInk(false);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }, [open]);

  if (!open) return null;

  const getPoint = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(event.pointerId);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const pt = getPoint(event);
    drawingRef.current = true;
    setHasInk(true);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 3.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const pt = getPoint(event);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasInk(false);
  };

  const handleConfirm = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasInk) return;
    onSave(canvas.toDataURL("image/png"));
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="signature-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{
        backgroundColor: "rgba(15, 23, 42, 0.55)",
        overscrollBehavior: "contain",
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="dk-modal-enter sheet-card w-full max-w-lg rounded-2xl p-5 space-y-4"
        style={{ backgroundColor: "var(--surface-paper)" }}
      >
        <div className="flex items-center justify-between gap-3">
          <h2
            id="signature-modal-title"
            className="text-base font-bold"
            style={{ color: "var(--ink-primary)" }}
          >
            Buat Tanda Tangan
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup papan tanda tangan"
            className="btn-ghost w-11 h-11 rounded-lg inline-flex items-center justify-center"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 text-xs">
          <span style={{ color: "var(--ink-muted)" }}>
            Gambar tanda tangan menggunakan mouse atau jari.
          </span>
          <div className="flex items-center gap-1.5">
            {[
              { hex: "#0f172a", label: "Hitam" },
              { hex: "#1b4d89", label: "Biru tinta" },
            ].map((swatch) => (
              <button
                key={swatch.hex}
                type="button"
                onClick={() => setInkColor(swatch.hex)}
                aria-label={`Pilih warna tinta ${swatch.label}`}
                aria-pressed={inkColor === swatch.hex}
                className="w-8 h-8 rounded-full border-2 flex items-center justify-center"
                style={{
                  borderColor:
                    inkColor === swatch.hex
                      ? "var(--brand-primary)"
                      : "var(--border-strong)",
                }}
              >
                <span
                  className="w-4 h-4 rounded-full"
                  style={{ backgroundColor: swatch.hex }}
                />
              </button>
            ))}
          </div>
        </div>

        <div
          className="rounded-lg border overflow-hidden bg-white"
          style={{ borderColor: "var(--border-strong)" }}
        >
          <canvas
            ref={canvasRef}
            width={640}
            height={240}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="w-full h-48 sm:h-52 touch-none block cursor-crosshair"
          />
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={handleClear}
            className="btn-ghost min-h-[44px] px-4 rounded-lg text-sm font-medium"
          >
            Hapus Coretan
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="btn-ghost min-h-[44px] px-4 rounded-lg text-sm font-medium"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={!hasInk}
              className="btn-accent min-h-[44px] px-4 rounded-lg text-sm font-semibold"
            >
              Sisipkan ke Halaman
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
