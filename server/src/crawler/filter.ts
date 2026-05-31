export function matchesKeywords(title: string, includeWords: string[], excludeWords: string[]): boolean {
  if (includeWords.length === 0) return false;

  for (const ew of excludeWords) {
    if (ew && title.includes(ew)) return false;
  }

  for (const iw of includeWords) {
    if (iw && title.includes(iw)) return true;
  }

  return false;
}

export function parseWords(raw: string): string[] {
  if (!raw || !raw.trim()) return [];
  return raw
    .split(/[,，;；]/)
    .map((s) => s.trim())
    .filter(Boolean);
}
