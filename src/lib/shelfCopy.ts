import { sanitizeHttpUrl } from './progress';

export type CopyEntry = { title: string; url: string };

// O título pode ter sido editado pelo leitor. Só o endereço identifica uma repetição.
export function planCopy(source: readonly CopyEntry[], local: readonly CopyEntry[]) {
  const seen = new Set(local.map(item => sanitizeHttpUrl(item.url)));
  const entries: CopyEntry[] = [];
  for (const item of source) {
    const url = sanitizeHttpUrl(item.url);
    if (!url) throw new Error('Endereço inválido. Nenhum link salvo.');
    if (seen.has(url)) continue;
    seen.add(url);
    entries.push({ title: item.title, url });
  }
  return { entries, duplicates: source.length - entries.length };
}
