"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ChevronIcon,
  CloseIcon,
  CompressImageIcon,
  CompressPdfIcon,
  EditPdfIcon,
  ImageToPdfIcon,
  MergePdfIcon,
  MoonIcon,
  MoreGridIcon,
  ShieldLocalIcon,
  SplitPdfIcon,
  SunIcon,
} from "./Icons";

export const NAV_TOOLS = [
  {
    href: "/compress-image",
    label: "Kompres Foto",
    navLabel: "Kompres Foto",
    shortLabel: "Foto",
    tone: "secondary" as const,
    Icon: CompressImageIcon,
  },
  {
    href: "/compress-pdf",
    label: "Kompres PDF",
    navLabel: "Kompres PDF",
    shortLabel: "Kompres",
    tone: "secondary" as const,
    Icon: CompressPdfIcon,
  },
  {
    href: "/merge-pdf",
    label: "Merge PDF",
    navLabel: "Merge PDF",
    shortLabel: "Merge",
    tone: "primary" as const,
    Icon: MergePdfIcon,
  },
  {
    href: "/split-pdf",
    label: "Split PDF",
    navLabel: "Split PDF",
    shortLabel: "Split",
    tone: "primary" as const,
    Icon: SplitPdfIcon,
  },
  {
    href: "/edit-pdf",
    label: "Edit PDF",
    navLabel: "Edit PDF",
    shortLabel: "Edit",
    tone: "accent" as const,
    Icon: EditPdfIcon,
  },
  {
    href: "/image-to-pdf",
    label: "Gambar ke PDF",
    navLabel: "Gambar ke PDF",
    shortLabel: "Foto-PDF",
    tone: "primary" as const,
    Icon: ImageToPdfIcon,
  },
];

const DESKTOP_VISIBLE_COUNT = 4;
const MOBILE_PRIMARY_HREFS = [
  "/compress-image",
  "/compress-pdf",
  "/edit-pdf",
  "/image-to-pdf",
];

function getActivePillStyle(tone: "primary" | "secondary" | "accent") {
  if (tone === "secondary") {
    return {
      backgroundColor: "var(--brand-secondary)",
      color: "var(--brand-secondary-on-action)",
    };
  }
  if (tone === "accent") {
    return {
      backgroundColor: "var(--brand-accent)",
      color: "var(--brand-accent-on-action)",
    };
  }
  return {
    backgroundColor: "var(--brand-primary-action)",
    color: "var(--brand-primary-on-action)",
  };
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [isDark, setIsDark] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [desktopMoreOpen, setDesktopMoreOpen] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);

  const desktopDropdownRef = useRef<HTMLDivElement | null>(null);
  const desktopTriggerRef = useRef<HTMLButtonElement | null>(null);
  const mobileTriggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    setMounted(true);
    setIsDark(document.documentElement.classList.contains("dark"));
  }, []);

  useEffect(() => {
    setDesktopMoreOpen(false);
    setMobileMoreOpen(false);
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    window.scrollTo({
      top: 0,
      behavior: prefersReduced ? "auto" : "smooth",
    });
  }, [pathname]);

  useEffect(() => {
    if (!desktopMoreOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setDesktopMoreOpen(false);
        desktopTriggerRef.current?.focus();
      }
    };
    const onPointerDown = (event: MouseEvent) => {
      if (
        desktopDropdownRef.current &&
        !desktopDropdownRef.current.contains(event.target as Node)
      ) {
        setDesktopMoreOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [desktopMoreOpen]);

  useEffect(() => {
    if (!mobileMoreOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileMoreOpen(false);
        mobileTriggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMoreOpen]);

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    document.documentElement.classList.toggle("dark", nextDark);
    try {
      localStorage.setItem("sdmkit-theme", nextDark ? "dark" : "light");
    } catch {
      // Ignore storage failures in restricted browsing contexts.
    }
  };

  const desktopPrimaryTools = NAV_TOOLS.slice(0, DESKTOP_VISIBLE_COUNT);
  const desktopOverflowTools = NAV_TOOLS.slice(DESKTOP_VISIBLE_COUNT);
  const isDesktopOverflowActive = desktopOverflowTools.some(
    (tool) => tool.href === pathname
  );

  const mobilePrimaryTools = MOBILE_PRIMARY_HREFS.map(
    (href) => NAV_TOOLS.find((tool) => tool.href === href)!
  );
  const isMobileOverflowActive =
    pathname !== "/" && !MOBILE_PRIMARY_HREFS.includes(pathname);

  return (
    <div className="min-h-dvh flex flex-col">
      <a
        href="#konten-utama"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2.5 focus:rounded-full btn-primary text-sm font-semibold"
      >
        Lewati ke konten utama
      </a>

      {/* Floating Pill Header */}
      <header className="sticky top-0 z-30 pt-3 px-3 sm:px-6 pointer-events-none">
        <div className="max-w-5xl mx-auto pointer-events-auto">
          <div className="pill-chrome rounded-full h-14 px-2 sm:px-2.5 flex items-center justify-between gap-2">
            <Link
              href="/"
              aria-current={pathname === "/" ? "page" : undefined}
              className="pill-nav-link inline-flex items-center gap-2.5 min-h-[44px] pl-2.5 pr-3.5 rounded-full font-bold tracking-tight text-sm sm:text-base shrink-0"
              style={{
                color: "var(--ink-primary)",
                backgroundColor:
                  pathname === "/" ? "var(--surface-subtle)" : "transparent",
              }}
            >
              <img
                src="/images/logobps.png"
                alt="Logo SDMKit"
                width={36}
                height={28}
                fetchPriority="high"
                className="h-7 w-auto object-contain shrink-0"
              />
              <span translate="no">SDMKit</span>
            </Link>

            <nav
              aria-label="Navigasi alat utama"
              className="hidden lg:flex items-center gap-1 p-1 rounded-full"
              style={{ backgroundColor: "var(--surface-subtle)" }}
            >
              {desktopPrimaryTools.map((tool) => {
                const active = pathname === tool.href;
                const activeStyle = active
                  ? getActivePillStyle(tool.tone)
                  : undefined;
                return (
                  <Link
                    key={tool.href}
                    href={tool.href}
                    aria-current={active ? "page" : undefined}
                    className="pill-nav-link px-3.5 min-h-[38px] inline-flex items-center text-sm font-semibold rounded-full whitespace-nowrap"
                    style={
                      activeStyle ?? {
                        color: "var(--ink-muted)",
                        backgroundColor: "transparent",
                      }
                    }
                  >
                    {tool.navLabel}
                  </Link>
                );
              })}

              {desktopOverflowTools.length > 0 && (
                <div ref={desktopDropdownRef} className="relative">
                  <button
                    ref={desktopTriggerRef}
                    type="button"
                    onClick={() => setDesktopMoreOpen((prev) => !prev)}
                    aria-expanded={desktopMoreOpen}
                    aria-haspopup="menu"
                    aria-controls="desktop-nav-dropdown"
                    className="pill-nav-link px-3.5 min-h-[38px] inline-flex items-center gap-1.5 text-sm font-semibold rounded-full whitespace-nowrap"
                    style={
                      isDesktopOverflowActive || desktopMoreOpen
                        ? getActivePillStyle("primary")
                        : {
                            color: "var(--ink-muted)",
                            backgroundColor: "transparent",
                          }
                    }
                  >
                    <span>Lainnya</span>
                    <ChevronIcon
                      className="w-3.5 h-3.5 transition-transform duration-200"
                      style={{
                        transform: desktopMoreOpen
                          ? "rotate(180deg)"
                          : "rotate(0deg)",
                      }}
                    />
                  </button>

                  <div
                    id="desktop-nav-dropdown"
                    role="menu"
                    aria-label="Alat tambahan SDMKit"
                    aria-hidden={!desktopMoreOpen}
                    inert={!desktopMoreOpen || undefined}
                    className={`pill-chrome absolute right-0 top-[calc(100%+0.6rem)] min-w-[210px] rounded-2xl p-1.5 space-y-1 z-50 origin-top-right transition-[opacity,transform,visibility] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      desktopMoreOpen
                        ? "opacity-100 translate-y-0 scale-100 visible pointer-events-auto"
                        : "opacity-0 -translate-y-2 scale-95 invisible pointer-events-none"
                    }`}
                  >
                    {desktopOverflowTools.map((tool) => {
                      const active = pathname === tool.href;
                      const Icon = tool.Icon;
                      const activeStyle = active
                        ? getActivePillStyle(tool.tone)
                        : undefined;
                      return (
                        <Link
                          key={tool.href}
                          href={tool.href}
                          role="menuitem"
                          tabIndex={desktopMoreOpen ? 0 : -1}
                          aria-current={active ? "page" : undefined}
                          className="pill-nav-link min-h-[44px] px-3 rounded-xl flex items-center gap-2.5 text-sm font-semibold whitespace-nowrap"
                          style={
                            activeStyle ?? {
                              color: "var(--ink-primary)",
                              backgroundColor: "transparent",
                            }
                          }
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span>{tool.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}
            </nav>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={
                  mounted && isDark
                    ? "Ganti ke mode terang"
                    : "Ganti ke mode gelap"
                }
                title={mounted && isDark ? "Mode terang" : "Mode gelap"}
                className="btn-ghost w-11 h-11 rounded-full inline-flex items-center justify-center"
              >
                {mounted && isDark ? (
                  <SunIcon className="w-4 h-4" />
                ) : (
                  <MoonIcon className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        </div>
      </header>

      <main
        id="konten-utama"
        className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-6 sm:pt-9 pb-[calc(6.5rem+env(safe-area-inset-bottom))] lg:pb-12"
      >
        <div key={pathname} className="dk-reveal">
          {children}
        </div>
      </main>

      <footer
        className="border-t mt-auto pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:pb-0"
        style={{
          backgroundColor: "var(--surface-paper)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
          <div
            className="flex items-start sm:items-center gap-2"
            style={{ color: "var(--ink-muted)" }}
          >
            <ShieldLocalIcon
              className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0"
              style={{ color: "var(--brand-secondary-ink)" }}
            />
            <span>
              File diproses 100% di browser Anda dan tidak pernah diunggah ke
              server.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {NAV_TOOLS.map((tool) => (
              <Link
                key={tool.href}
                href={tool.href}
                className="py-2 underline-offset-4 hover:underline"
                style={{ color: "var(--ink-muted)" }}
              >
                {tool.label}
              </Link>
            ))}
          </div>
        </div>
      </footer>

      {/* Backdrop for mobile "Lainnya" tray (smooth fade in & out) */}
      <div
        aria-hidden="true"
        onClick={() => setMobileMoreOpen(false)}
        className={`lg:hidden fixed inset-0 z-30 transition-[opacity,visibility] duration-250 ease-out ${
          mobileMoreOpen
            ? "opacity-100 visible pointer-events-auto"
            : "opacity-0 invisible pointer-events-none"
        }`}
        style={{ backgroundColor: "rgba(15, 23, 42, 0.28)" }}
      />

      {/* Floating mobile "Lainnya" tray (smooth rise & tuck animation) */}
      <div
        id="mobile-more-tools"
        role="dialog"
        aria-label="Semua alat SDMKit"
        aria-hidden={!mobileMoreOpen}
        inert={!mobileMoreOpen || undefined}
        className={`lg:hidden fixed inset-x-2 mx-auto max-w-[30rem] z-40 pill-chrome rounded-3xl p-3 space-y-2 origin-bottom transition-[opacity,transform,visibility] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          mobileMoreOpen
            ? "opacity-100 translate-y-0 scale-100 visible pointer-events-auto"
            : "opacity-0 translate-y-5 scale-95 invisible pointer-events-none"
        }`}
        style={{
          bottom: "calc(5rem + env(safe-area-inset-bottom))",
          overscrollBehavior: "contain",
        }}
      >
        <div className="flex items-center justify-between px-2 pt-0.5">
          <span
            className="text-xs font-semibold uppercase tracking-wide"
            style={{ color: "var(--ink-muted)" }}
          >
            Semua Alat SDMKit
          </span>
          <button
            type="button"
            tabIndex={mobileMoreOpen ? 0 : -1}
            onClick={() => {
              setMobileMoreOpen(false);
              mobileTriggerRef.current?.focus();
            }}
            aria-label="Tutup daftar alat"
            className="btn-ghost w-9 h-9 rounded-full inline-flex items-center justify-center"
          >
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          {NAV_TOOLS.map((tool) => {
            const active = pathname === tool.href;
            const Icon = tool.Icon;
            const activeStyle = active
              ? getActivePillStyle(tool.tone)
              : undefined;
            return (
              <Link
                key={tool.href}
                href={tool.href}
                tabIndex={mobileMoreOpen ? 0 : -1}
                aria-current={active ? "page" : undefined}
                className="pill-nav-link min-h-[44px] px-3 rounded-2xl flex items-center gap-2 text-xs font-semibold"
                style={
                  activeStyle ?? {
                    color: "var(--ink-primary)",
                    backgroundColor: "var(--surface-subtle)",
                  }
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{tool.label}</span>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Mobile & Tablet Floating Bottom Pill Navigation Dock */}
      <nav
        aria-label="Navigasi cepat bawah"
        className="lg:hidden fixed left-1/2 -translate-x-1/2 z-40 w-[min(calc(100vw-1rem),30rem)]"
        style={{ bottom: "calc(0.75rem + env(safe-area-inset-bottom))" }}
      >
        <div className="pill-chrome rounded-full p-1.5 grid grid-cols-5 gap-1">
          {mobilePrimaryTools.map((tool) => {
            const active = pathname === tool.href;
            const Icon = tool.Icon;
            const activeStyle = active
              ? getActivePillStyle(tool.tone)
              : undefined;
            return (
              <Link
                key={tool.href}
                href={tool.href}
                aria-current={active ? "page" : undefined}
                aria-label={tool.label}
                className="pill-nav-link min-h-[46px] px-1 py-1 rounded-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold leading-none"
                style={
                  activeStyle ?? {
                    color: "var(--ink-muted)",
                    backgroundColor: "transparent",
                  }
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate max-w-full">{tool.shortLabel}</span>
              </Link>
            );
          })}

          <button
            ref={mobileTriggerRef}
            type="button"
            onClick={() => setMobileMoreOpen((prev) => !prev)}
            aria-expanded={mobileMoreOpen}
            aria-controls="mobile-more-tools"
            className="pill-nav-link min-h-[46px] px-1 py-1 rounded-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold leading-none"
            style={
              mobileMoreOpen || isMobileOverflowActive
                ? getActivePillStyle("primary")
                : {
                    color: "var(--ink-muted)",
                    backgroundColor: "transparent",
                  }
            }
          >
            <span
              className="inline-flex items-center justify-center transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{
                transform: mobileMoreOpen ? "rotate(90deg)" : "rotate(0deg)",
              }}
            >
              {mobileMoreOpen ? (
                <CloseIcon className="w-4 h-4 shrink-0" />
              ) : (
                <MoreGridIcon className="w-4 h-4 shrink-0" />
              )}
            </span>
            <span className="truncate max-w-full">
              {mobileMoreOpen ? "Tutup" : "Lainnya"}
            </span>
          </button>
        </div>
      </nav>
    </div>
  );
}
