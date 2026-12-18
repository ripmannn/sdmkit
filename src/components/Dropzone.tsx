"use client";

import { useId, useRef, useState } from "react";
import { AlertIcon, UploadTrayIcon } from "./Icons";
import { ProcessingSpinner } from "./ProgressBar";

interface DropzoneProps {
  accept: string;
  multiple?: boolean;
  disabled?: boolean;
  title: string;
  subtitle: string;
  buttonLabel: string;
  onFilesSelected: (files: File[]) => void;
  compact?: boolean;
  limitNote?: string;
  warningMessage?: string | null;
  errorMessage?: string | null;
}

export function Dropzone({
  accept,
  multiple = false,
  disabled = false,
  title,
  subtitle,
  buttonLabel,
  onFilesSelected,
  compact = false,
  limitNote = "Disarankan maks. 50 MB per file · Diproses 100% lokal di browser.",
  warningMessage,
  errorMessage,
}: DropzoneProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const dragDepthRef = useRef(0);

  const handleFiles = (fileList: FileList | null) => {
    if (disabled || !fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    onFilesSelected(multiple ? files : [files[0]]);
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  };

  return (
    <div className="space-y-3">
      <div
        aria-disabled={disabled || undefined}
        onDragEnter={(event) => {
          event.preventDefault();
          if (disabled) return;
          dragDepthRef.current += 1;
          setDragging(true);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          event.dataTransfer.dropEffect = disabled ? "none" : "copy";
        }}
        onDragLeave={(event) => {
          event.preventDefault();
          if (disabled) return;
          dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
          if (dragDepthRef.current === 0) setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          dragDepthRef.current = 0;
          setDragging(false);
          if (disabled) return;
          handleFiles(event.dataTransfer.files);
        }}
        className={`relative overflow-hidden sheet-corner rounded-2xl border-2 transition-[background-color,border-color,transform,box-shadow] duration-200 ${
          disabled ? "border-solid" : "border-dashed"
        } ${compact ? "p-4 sm:p-5" : "px-5 py-9 sm:px-8 sm:py-12"}`}
        style={{
          backgroundColor: disabled
            ? "var(--brand-primary-soft)"
            : dragging
            ? "var(--brand-accent-soft)"
            : "var(--surface-paper)",
          borderColor: disabled
            ? "var(--brand-primary)"
            : dragging
            ? "var(--brand-accent)"
            : "var(--border-strong)",
          transform: dragging && !disabled ? "scale(1.01)" : "scale(1)",
          boxShadow:
            dragging && !disabled
              ? "var(--shadow-sheet-hover)"
              : "var(--shadow-sheet)",
        }}
      >
        {disabled && (
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-1 overflow-hidden"
            style={{ backgroundColor: "rgba(45, 149, 201, 0.16)" }}
          >
            <div
              className="dk-scan-bar h-full w-1/3 rounded-full"
              style={{
                background:
                  "linear-gradient(90deg, transparent, var(--brand-primary), var(--brand-secondary), transparent)",
              }}
            />
          </div>
        )}

        <input
          id={inputId}
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          className="sr-only"
          onChange={(event) => handleFiles(event.target.files)}
        />

        <div
          className={`flex ${
            compact
              ? "flex-col sm:flex-row sm:items-center justify-between gap-4"
              : "flex-col items-center text-center gap-4"
          }`}
        >
          <div
            className={`flex ${
              compact ? "items-center gap-3.5" : "flex-col items-center gap-3"
            }`}
          >
            <span
              className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-colors"
              style={{
                backgroundColor: disabled
                  ? "var(--surface-paper)"
                  : dragging
                  ? "var(--brand-accent)"
                  : "var(--surface-subtle)",
                color: disabled
                  ? "var(--brand-primary-ink)"
                  : dragging
                  ? "var(--brand-accent-on-action)"
                  : "var(--brand-primary-ink)",
              }}
            >
              {disabled ? (
                <ProcessingSpinner className="w-5 h-5" />
              ) : (
                <UploadTrayIcon className="w-5 h-5" />
              )}
            </span>

            <div className={compact ? "text-left" : "space-y-1 max-w-md"}>
              <p
                className="font-semibold text-sm sm:text-base"
                style={{ color: "var(--ink-primary)" }}
              >
                {disabled
                  ? "Sedang memproses dokumen Anda…"
                  : dragging
                  ? "Lepaskan file di sini"
                  : title}
              </p>
              <p
                className="text-xs sm:text-sm"
                style={{ color: "var(--ink-muted)" }}
              >
                {disabled
                  ? "Mohon tunggu sebentar hingga proses selesai di browser."
                  : subtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
            className="btn-primary min-h-[44px] px-5 rounded-xl inline-flex items-center justify-center gap-2 text-sm font-semibold shrink-0"
          >
            {disabled ? (
              <>
                <ProcessingSpinner className="w-4 h-4" />
                <span>Memproses…</span>
              </>
            ) : (
              buttonLabel
            )}
          </button>
        </div>

        {limitNote && !compact && (
          <div
            className="mt-4 rounded-xl border px-3.5 py-2.5 flex items-start gap-2.5 text-left text-xs sm:text-sm font-medium"
            style={{
              backgroundColor: "var(--brand-accent-soft)",
              borderColor: "var(--brand-accent)",
              color: "var(--brand-accent-ink)",
            }}
          >
            <AlertIcon className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{limitNote}</span>
          </div>
        )}
      </div>

      {warningMessage && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-lg border px-4 py-3 flex items-start gap-2.5 text-sm"
          style={{
            backgroundColor: "var(--brand-accent-soft)",
            borderColor: "var(--brand-accent)",
            color: "var(--brand-accent-ink)",
          }}
        >
          <AlertIcon className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{warningMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-lg border px-4 py-3 flex items-start gap-2.5 text-sm"
          style={{
            backgroundColor: "var(--danger-bg)",
            borderColor: "var(--danger-border)",
            color: "var(--danger-ink)",
          }}
        >
          <AlertIcon className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}
    </div>
  );
}
