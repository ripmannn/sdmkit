"use client";

interface ProgressBarProps {
  value?: number; // 0..100; omit for indeterminate scanning state
  label: string;
}

export function ProcessingSpinner({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`dk-spin shrink-0 ${className}`}
    >
      <circle
        cx="12"
        cy="12"
        r="9"
        stroke="currentColor"
        strokeOpacity="0.22"
        strokeWidth="2.5"
      />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ProgressBar({ value, label }: ProgressBarProps) {
  const isIndeterminate = typeof value !== "number";
  const clamped = isIndeterminate
    ? 0
    : Math.max(0, Math.min(100, Math.round(value)));

  return (
    <div
      role="status"
      aria-live="polite"
      className="dk-modal-enter sheet-card rounded-2xl p-4 space-y-3 border"
      style={{
        borderColor: "var(--brand-primary)",
        backgroundColor: "var(--surface-paper)",
      }}
    >
      <div className="flex items-center justify-between gap-3 text-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="w-7 h-7 rounded-full flex items-center justify-center shrink-0"
            style={{
              backgroundColor: "var(--brand-primary-soft)",
              color: "var(--brand-primary-ink)",
            }}
          >
            <ProcessingSpinner className="w-4 h-4" />
          </span>
          <span
            className="font-semibold truncate"
            style={{ color: "var(--ink-primary)" }}
          >
            {label}
          </span>
        </div>

        {!isIndeterminate && (
          <span
            className="font-mono-tabular text-xs font-semibold px-2.5 py-1 rounded-full shrink-0"
            style={{
              backgroundColor: "var(--brand-primary-soft)",
              color: "var(--brand-primary-ink)",
            }}
          >
            {clamped}%
          </span>
        )}
      </div>

      <div
        role="progressbar"
        aria-valuenow={isIndeterminate ? undefined : clamped}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
        className="relative w-full h-2.5 rounded-full overflow-hidden"
        style={{ backgroundColor: "var(--surface-subtle)" }}
      >
        {isIndeterminate ? (
          <div
            className="dk-scan-bar absolute inset-y-0 left-0 w-1/3 rounded-full"
            style={{
              background:
                "linear-gradient(90deg, transparent, var(--brand-primary), var(--brand-secondary), transparent)",
            }}
          />
        ) : (
          <div
            className="relative h-full rounded-full overflow-hidden transition-[width] duration-200 ease-out"
            style={{
              width: `${clamped}%`,
              background:
                "linear-gradient(90deg, var(--brand-primary), var(--brand-secondary))",
            }}
          >
            {clamped < 100 && (
              <span
                aria-hidden="true"
                className="dk-progress-sheen absolute inset-y-0 left-0 w-1/2"
                style={{
                  background:
                    "linear-gradient(90deg, transparent, rgba(255,255,255,0.48), transparent)",
                }}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
