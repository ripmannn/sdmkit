"use client";

import { useState } from "react";
import { ChevronIcon } from "./Icons";

interface MobileControlSheetProps {
  title: string;
  summary?: string;
  children: React.ReactNode;
}

/**
 * Desktop: sticky right-hand parameter panel.
 * Mobile: smoothly collapsible panel so the preview/canvas stays reachable with one thumb.
 */
export function MobileControlSheet({
  title,
  summary,
  children,
}: MobileControlSheetProps) {
  const [openMobile, setOpenMobile] = useState(true);

  return (
    <aside
      aria-label={title}
      className="sheet-card rounded-2xl lg:sticky lg:top-20 overflow-hidden"
    >
      <button
        type="button"
        onClick={() => setOpenMobile((prev) => !prev)}
        aria-expanded={openMobile}
        className="lg:hidden w-full min-h-[48px] px-4 py-3 flex items-center justify-between gap-3 text-left border-b transition-colors duration-200"
        style={{ borderColor: openMobile ? "var(--border-subtle)" : "transparent" }}
      >
        <div className="min-w-0">
          <div
            className="text-sm font-semibold"
            style={{ color: "var(--ink-primary)" }}
          >
            {title}
          </div>
          {summary && (
            <div
              className="text-xs truncate"
              style={{ color: "var(--ink-muted)" }}
            >
              {summary}
            </div>
          )}
        </div>
        <ChevronIcon
          className="w-4 h-4 shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{
            transform: openMobile ? "rotate(180deg)" : "rotate(0deg)",
            color: "var(--ink-muted)",
          }}
        />
      </button>

      <div
        className="hidden lg:block px-5 py-4 border-b"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <h2
          className="text-sm font-semibold"
          style={{ color: "var(--ink-primary)" }}
        >
          {title}
        </h2>
      </div>

      <div
        className={`dk-accordion lg:grid-rows-[1fr] lg:opacity-100 lg:visible ${
          openMobile
            ? "grid-rows-[1fr] opacity-100 visible"
            : "grid-rows-[0fr] opacity-0 invisible"
        }`}
      >
        <div className="overflow-hidden min-h-0">
          <div className="p-4 sm:p-5 space-y-5">{children}</div>
        </div>
      </div>
    </aside>
  );
}
