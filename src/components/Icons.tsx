import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

const baseProps: IconProps = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "square",
  strokeLinejoin: "miter",
  "aria-hidden": true,
};

/** Folded sheet brand mark (square miter geometry, paper-desk identity motif). */
export function SheetMarkIcon(props: IconProps) {
  return (
    <svg {...baseProps} {...props}>
      <path d="M5 3h9l5 5v13H5V3Z" />
      <path d="M14 3v5h5" />
      <path d="M8.5 13.5h7M8.5 17h4.5" />
    </svg>
  );
}

/** Image compressor: inward crop arrows over a framed photo sheet. */
export function CompressImageIcon(props: IconProps) {
  return (
    <svg {...baseProps} {...props}>
      <rect x="3" y="4" width="18" height="16" rx="1.5" />
      <path d="M6.5 16l3.5-4 2.8 3 2.2-2.2 2.5 3.2" />
      <circle cx="9" cy="8.5" r="1.25" fill="currentColor" stroke="none" />
      <path d="M19 2v4h4M5 22v-4H1" strokeWidth={1.5} />
    </svg>
  );
}

/** PDF compressor: two inward arrows squeezing a folded document sheet. */
export function CompressPdfIcon(props: IconProps) {
  return (
    <svg {...baseProps} {...props}>
      <path d="M7 3h7l4 4v14H7V3Z" />
      <path d="M14 3v4h4" />
      <path d="M2 12h3.5M3.8 10l1.7 2-1.7 2" />
      <path d="M22 12h-3.5M20.2 10l-1.7 2 1.7 2" />
      <path d="M10 14h5" />
    </svg>
  );
}

/** Merge PDF: two sheets locking into one aligned stack. */
export function MergePdfIcon(props: IconProps) {
  return (
    <svg {...baseProps} {...props}>
      <path d="M4 5h8v11H4V5Z" />
      <path d="M12 8h8v11h-8V8Z" fill="var(--surface-paper)" />
      <path d="M12 8h8v11h-8V8Z" />
      <path d="M16 11v5M13.5 13.5h5" />
    </svg>
  );
}

/** Split PDF: dashed cut line dividing a document sheet. */
export function SplitPdfIcon(props: IconProps) {
  return (
    <svg {...baseProps} {...props}>
      <path d="M5 3h14v7H5V3Z" />
      <path d="M5 14h14v7H5v-7Z" />
      <path d="M2.5 12h3M9 12h3M15.5 12h3M21 12h.5" strokeDasharray="2 2" />
    </svg>
  );
}

/** Edit PDF: drafting nib over a ruled document corner. */
export function EditPdfIcon(props: IconProps) {
  return (
    <svg {...baseProps} {...props}>
      <path d="M5 4h10l4 4v12H5V4Z" />
      <path d="M15 4v4h4" />
      <path d="M9 15.5l5.5-5.5 2 2-5.5 5.5H9v-2Z" />
    </svg>
  );
}

export function UploadTrayIcon(props: IconProps) {
  return (
    <svg {...baseProps} {...props}>
      <path d="M12 15V4" />
      <path d="M8 8l4-4 4 4" />
      <path d="M4 15v5h16v-5" />
    </svg>
  );
}

export function DownloadIcon(props: IconProps) {
  return (
    <svg {...baseProps} {...props}>
      <path d="M12 4v11" />
      <path d="M8 11l4 4 4-4" />
      <path d="M4 17v3h16v-3" />
    </svg>
  );
}

export function TrashIcon(props: IconProps) {
  return (
    <svg {...baseProps} {...props}>
      <path d="M4 7h16" />
      <path d="M9 7V4h6v3" />
      <path d="M6 7l1 13h10l1-13" />
      <path d="M10 11v6M14 11v6" />
    </svg>
  );
}

export function RotateIcon(props: IconProps) {
  return (
    <svg {...baseProps} {...props}>
      <path d="M19 12a7 7 0 1 1-2.05-4.95L19 9" />
      <path d="M19 4v5h-5" />
    </svg>
  );
}

export function SunIcon(props: IconProps) {
  return (
    <svg {...baseProps} {...props}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2.5M12 19.5V22M4.93 4.93l1.77 1.77M17.3 17.3l1.77 1.77M2 12h2.5M19.5 12H22M4.93 19.07l1.77-1.77M17.3 6.7l1.77-1.77" />
    </svg>
  );
}

export function MoonIcon(props: IconProps) {
  return (
    <svg {...baseProps} {...props}>
      <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />
    </svg>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <svg {...baseProps} {...props}>
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

export function ChevronIcon(props: IconProps) {
  return (
    <svg {...baseProps} {...props}>
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

export function ArrowUpIcon(props: IconProps) {
  return (
    <svg {...baseProps} {...props}>
      <path d="M12 18V6M7 11l5-5 5 5" />
    </svg>
  );
}

export function ArrowDownIcon(props: IconProps) {
  return (
    <svg {...baseProps} {...props}>
      <path d="M12 6v12M7 13l5 5 5-5" />
    </svg>
  );
}

export function ShieldLocalIcon(props: IconProps) {
  return (
    <svg {...baseProps} {...props}>
      <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3Z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <svg {...baseProps} {...props}>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

export function AlertIcon(props: IconProps) {
  return (
    <svg {...baseProps} {...props}>
      <path d="M12 4L3 20h18L12 4Z" />
      <path d="M12 10v4.5M12 17.5v.5" />
    </svg>
  );
}

/** Image to PDF: photo frame tucked onto a document sheet. */
export function ImageToPdfIcon(props: IconProps) {
  return (
    <svg {...baseProps} {...props}>
      <path d="M5 3h10l4 4v14H5V3Z" />
      <path d="M15 3v4h4" />
      <rect x="8" y="10" width="8" height="7" rx="0.5" />
      <path d="M8.5 16l2.4-2.6 1.8 1.8 1.3-1.4 1.5 2.2" />
    </svg>
  );
}

/** Compact grid icon for mobile "Lainnya" menu pill. */
export function MoreGridIcon(props: IconProps) {
  return (
    <svg {...baseProps} {...props}>
      <rect x="4" y="4" width="6.5" height="6.5" rx="1" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1" />
    </svg>
  );
}
