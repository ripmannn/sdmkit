export interface ParsedRangeResult {
  pages: number[]; // 1-based sorted unique page numbers
  groups: number[][]; // 1-based page groups preserving user-entered segments
  error: string | null;
}

/**
 * Parses human page range strings like "1-3, 5, 8-10" against totalPages.
 * Returns deduplicated sorted page numbers and per-segment groups.
 */
export function parsePageRanges(input: string, totalPages: number): ParsedRangeResult {
  if (totalPages < 1 || !Number.isInteger(totalPages)) {
    return { pages: [], groups: [], error: "Jumlah halaman PDF tidak valid." };
  }

  const trimmed = input.trim();
  if (!trimmed) {
    return {
      pages: [],
      groups: [],
      error: "Masukkan rentang halaman, misalnya 1-3, 5.",
    };
  }

  const tokens = trimmed.split(",").map((part) => part.trim()).filter(Boolean);
  if (tokens.length === 0) {
    return {
      pages: [],
      groups: [],
      error: "Masukkan minimal satu nomor halaman.",
    };
  }

  const seen = new Set<number>();
  const groups: number[][] = [];

  for (const token of tokens) {
    if (/^\d+$/.test(token)) {
      const page = Number.parseInt(token, 10);
      if (page < 1 || page > totalPages) {
        return {
          pages: [],
          groups: [],
          error: `Halaman ${page} di luar batas dokumen (1 sampai ${totalPages}).`,
        };
      }
      seen.add(page);
      groups.push([page]);
      continue;
    }

    const match = /^(\d+)\s*-\s*(\d+)$/.exec(token);
    if (!match) {
      return {
        pages: [],
        groups: [],
        error: `Format "${token}" tidak dikenali. Gunakan angka atau rentang seperti 1-3, 5.`,
      };
    }

    const start = Number.parseInt(match[1], 10);
    const end = Number.parseInt(match[2], 10);

    if (start < 1 || end < 1 || start > totalPages || end > totalPages) {
      return {
        pages: [],
        groups: [],
        error: `Rentang ${start}-${end} melewati batas dokumen (1 sampai ${totalPages}).`,
      };
    }

    if (start > end) {
      return {
        pages: [],
        groups: [],
        error: `Rentang ${start}-${end} terbalik. Angka awal harus lebih kecil atau sama dengan angka akhir.`,
      };
    }

    const group: number[] = [];
    for (let p = start; p <= end; p += 1) {
      seen.add(p);
      group.push(p);
    }
    groups.push(group);
  }

  const pages = Array.from(seen).sort((a, b) => a - b);
  return { pages, groups, error: null };
}

export function formatPagesToRange(pages: number[]): string {
  const unique = Array.from(new Set(pages)).filter((n) => n >= 1).sort((a, b) => a - b);
  if (unique.length === 0) return "";

  const parts: string[] = [];
  let start = unique[0];
  let prev = unique[0];

  for (let i = 1; i < unique.length; i += 1) {
    const current = unique[i];
    if (current === prev + 1) {
      prev = current;
    } else {
      parts.push(start === prev ? `${start}` : `${start}-${prev}`);
      start = current;
      prev = current;
    }
  }
  parts.push(start === prev ? `${start}` : `${start}-${prev}`);
  return parts.join(", ");
}
