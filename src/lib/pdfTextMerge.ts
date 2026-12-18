export interface DetectedTextBlock {
  id: string;
  originalText: string;
  nx: number;
  ny: number;
  nw: number;
  nh: number;
  fontSizePt: number;
}

export interface RawTextSpan {
  str: string;
  nx: number;
  ny: number;
  nw: number;
  nh: number;
  fontSizePt: number;
}

/**
 * Merges fragmented PDF text spans that sit on the same visual line
 * so users click a readable phrase/field instead of isolated characters.
 */
export function mergeTextSpans(
  spans: RawTextSpan[],
  pagePrefix: string
): DetectedTextBlock[] {
  const cleaned = spans
    .filter((s) => s.str.trim().length > 0 && s.nw > 0 && s.nh > 0)
    .sort((a, b) => {
      if (Math.abs(a.ny - b.ny) > Math.min(a.nh, b.nh) * 0.45) {
        return a.ny - b.ny;
      }
      return a.nx - b.nx;
    });

  const blocks: DetectedTextBlock[] = [];

  for (const span of cleaned) {
    const prev = blocks[blocks.length - 1];
    const sameLine =
      prev &&
      Math.abs(span.ny - prev.ny) <= Math.max(prev.nh, span.nh) * 0.45 &&
      Math.abs(span.fontSizePt - prev.fontSizePt) <= 3;

    const prevRight = prev ? prev.nx + prev.nw : 0;
    const gap = span.nx - prevRight;
    // Merge words close enough to belong to the same line/phrase, but keep distinct table columns separate.
    const closeEnough = prev && gap >= -prev.nh * 0.4 && gap <= Math.max(prev.nh, span.nh) * 1.1;

    if (sameLine && closeEnough) {
      const needsSpace =
        gap > Math.max(prev.nh, span.nh) * 0.14 &&
        !prev.originalText.endsWith(" ") &&
        !span.str.startsWith(" ");
      prev.originalText = `${prev.originalText}${needsSpace ? " " : ""}${span.str}`;
      const newRight = Math.max(prevRight, span.nx + span.nw);
      const newTop = Math.min(prev.ny, span.ny);
      const newBottom = Math.max(prev.ny + prev.nh, span.ny + span.nh);
      prev.nx = Math.min(prev.nx, span.nx);
      prev.ny = newTop;
      prev.nw = newRight - prev.nx;
      prev.nh = newBottom - newTop;
    } else {
      blocks.push({
        id: `${pagePrefix}-tb-${blocks.length}`,
        originalText: span.str,
        nx: Math.max(0, Math.min(0.98, span.nx)),
        ny: Math.max(0, Math.min(0.98, span.ny)),
        nw: Math.max(0.01, Math.min(1, span.nw)),
        nh: Math.max(0.01, Math.min(0.25, span.nh)),
        fontSizePt: Math.max(7, Math.min(72, span.fontSizePt)),
      });
    }
  }

  return blocks;
}
