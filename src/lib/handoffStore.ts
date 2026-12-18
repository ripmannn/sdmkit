// In-memory client handoff so dropping files on "/" opens the target tool with files preloaded.
let pendingFiles: { target: string; files: File[] } | null = null;

export function setPendingFiles(target: string, files: File[]): void {
  pendingFiles = { target, files };
}

export function consumePendingFiles(target: string): File[] {
  if (!pendingFiles || pendingFiles.target !== target) return [];
  const files = pendingFiles.files;
  pendingFiles = null;
  return files;
}
