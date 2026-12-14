import type { ReadingEvent, SavedLinkItem } from '../types/shelf';

export function sanitizeRating(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5
    ? value : undefined;
}

export function sanitizeTags(raw: unknown): string[] | undefined {
  const values = typeof raw === 'string' ? [raw] : Array.isArray(raw) ? raw : [];
  const tags: string[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    if (typeof value !== 'string') continue;
    for (const part of value.split(',')) {
      const tag = Array.from(part.normalize().trim().replace(/\s+/g, ' ')).slice(0, 24).join('').trim();
      const key = tag.toLowerCase();
      if (!tag || seen.has(key)) continue;
      seen.add(key);
      tags.push(tag);
      if (tags.length === 10) return tags;
    }
  }
  return tags.length ? tags : undefined;
}

// A cópia JSON pode vir de fora. Recriar só os dois campos conhecidos e ordenar
// empates sem depender do idioma do dispositivo para o Drive convergir.
export function sanitizeHistory(raw: unknown): ReadingEvent[] | undefined {
  if (!Array.isArray(raw)) return;
  const events = new Map<string, ReadingEvent>();
  for (const entry of raw) {
    const { at, progress } = entry ?? {};
    if (typeof at !== 'string' || at.length !== 24 || typeof progress !== 'string') continue;
    const date = new Date(at);
    if (!Number.isFinite(date.getTime()) || date.toISOString() !== at) continue;
    const label = progress.trim().slice(0, 40);
    if (label) events.set(at + label, { at, progress: label });
  }
  if (!events.size) return;
  return [...events.values()].sort((a,b) => {
    if (a.at !== b.at) return a.at > b.at ? -1 : 1;
    return a.progress < b.progress ? -1 : a.progress > b.progress ? 1 : 0;
  }).slice(0, 100);
}

export function mergeHistory(left?: ReadingEvent[], right?: ReadingEvent[]) {
  return sanitizeHistory([...(left ?? []), ...(right ?? [])]);
}

// Registrar apenas salvamentos explícitos com progresso novo, nunca aberturas de página.
export function savedProgress(value: string | undefined, at: string, previous?: SavedLinkItem) {
  const progressLabel = value === undefined ? previous?.progressLabel : value.trim().slice(0, 40) || undefined;
  const readingHistory = progressLabel && progressLabel !== previous?.progressLabel
    ? mergeHistory([{ at, progress: progressLabel }], previous?.readingHistory)
    : previous?.readingHistory;
  return { progressLabel, readingHistory };
}
