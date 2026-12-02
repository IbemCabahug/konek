const MAX_JSON_FILE_BYTES = 1_048_576;

export async function downloadOrShareJson(
  filename: string,
  jsonText: string,
): Promise<'shared' | 'downloaded'> {
  const safeName = filename.endsWith('.json') ? filename : `${filename}.json`;
  const blob = new Blob([jsonText], { type: 'application/json' });

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File === 'function') {
    try {
      const file = new File([blob], safeName, { type: 'application/json' });
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: safeName,
          files: [file],
        });
        return 'shared';
      }
    } catch (err) {
      // Fall back to download unless user explicitly cancelled the share sheet
      if (err instanceof Error && err.name === 'AbortError') {
        throw err;
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}

export async function readJsonFile(file: File): Promise<string> {
  if (file.size > MAX_JSON_FILE_BYTES) {
    throw new Error(`File exceeds ${MAX_JSON_FILE_BYTES} byte limit`);
  }
  return file.text();
}

export async function copyJsonToClipboard(jsonText: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(jsonText);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}
