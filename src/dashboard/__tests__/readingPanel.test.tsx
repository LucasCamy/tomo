import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SavedLinkItem } from '../../types/shelf';
import { ReadingJournal, ReadingPanel, summarizeMonth } from '../ReadingPanel';

const now = new Date(2028, 1, 29, 18);
const item: SavedLinkItem = {
  id: 'a', tabId: 't', title: 'Livro A', url: 'https://example.org/a', domain: 'example.org',
  status: 'reading', pinned: false, createdAt: '', updatedAt: now.toISOString(),
};
const event = (date: Date, progress: string) => ({ at: date.toISOString(), progress });
const onOpen = () => {};

describe('leituras da estante', () => {
  afterEach(() => vi.useRealTimers());

  it('retoma até três títulos em leitura, priorizando progresso sobre edição de metadados', () => {
    const items: SavedLinkItem[] = [
      { ...item, readingHistory: [event(new Date(2026, 11, 1), '5')] },
      { ...item, id: 'b', title: 'Livro B', status: 'planned' },
      { ...item, id: 'c', title: 'Livro C', status: 'completed' },
      ...['D', 'E', 'F'].map((id, i) => ({
        ...item, id, title: 'Livro ' + id, updatedAt: new Date(2027, 0, i + 1).toISOString(),
      })),
    ];
    const html = renderToStaticMarkup(<ReadingPanel items={items} onOpen={onOpen} />);
    expect(html).toMatch(/Livro F.*Livro E.*Livro D/);
    expect(html).not.toMatch(/Livro [ABC]/);
    expect(html).toContain('aria-expanded="false"');
    expect(renderToStaticMarkup(<ReadingPanel items={[]} onOpen={onOpen} />)).toBe('');
  });

  it('conta dias locais e registros em ordem decrescente sem inventar leituras para itens antigos', () => {
    const result = summarizeMonth([
      { ...item, rating: 4, readingHistory: [
        event(new Date(2028, 2, 1), '6'), event(new Date(2028, 1, 29, 23, 59), '5'),
        event(new Date(2028, 1, 29), '4'), event(new Date(2028, 1, 1), '3'),
        event(new Date(2028, 0, 31, 23, 59), '2'),
      ] },
      { ...item, id: 'b', rating: 5, status: 'completed' },
      { ...item, id: 'c', status: 'paused' },
    ], now);
    expect(result).toMatchObject({ average: '4,5', reading: 1, completed: 1 });
    expect(result.days).toEqual(new Map([[1, 1], [29, 2]]));
    expect(result.entries.map(entry => entry.progress)).toEqual(['5', '4', '3']);
    expect(summarizeMonth([item], now).average).toBeNull();
  });

  it('oferece datas acessíveis, indicação de mês e paginação em dias de atividade intensa', () => {
    vi.useFakeTimers().setSystemTime(now);
    const items = [{ ...item, readingHistory: Array.from({ length: 8 }, (_, i) => event(now, String(i))) }];
    const html = renderToStaticMarkup(<ReadingJournal items={items} onOpen={onOpen} />);
    expect(html).toContain('Mês anterior');
    expect(html).toContain('29 de fevereiro de 2028 · 8 registros');
    expect(html).toContain('1 dia ativo · 8 registros');
    expect(html.match(/<time /g)).toHaveLength(6);
    expect(html).toContain('Ver mais registros');
  });
});
