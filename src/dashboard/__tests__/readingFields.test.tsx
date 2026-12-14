import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { SavedLinkItem } from '../../types/shelf';
import { ReadingFields, ReadingFilters } from '../ReadingFields';
import { filterShelf, listTags, type ShelfFilters } from '../shelfSelectors';

const first: SavedLinkItem = {
  id: 'a', title: 'Um', tabId: 't', url: 'https://example.org', domain: 'example.org',
  status: 'planned', tags: ['Aventura', 'Mistério'], rating: 4, pinned: false,
  createdAt: '2026-01-10', updatedAt: '2026-01-11',
};
const second: SavedLinkItem = {
  ...first, id: 'b', title: 'Dois', status: 'abandoned', tags: ['aventura'], rating: 5,
};
const legacy: SavedLinkItem = { ...first, id: 'c', pinned: true, tags: undefined, rating: undefined };
const all = [first, second, legacy];
const defaults: ShelfFilters = { status:'ALL', search:'', tag:'', rating:'' };
const names = new Map([['t','Estudos']]);

describe('Avaliação e tags na estante', () => {
  it('combina nota, busca, tag e estado com escopo e ordem estáveis', () => {
    expect(listTags(all)).toEqual([{ value:'aventura', label:'Aventura' }, { value:'mistério', label:'Mistério' }]);
    expect(filterShelf(all, {status:'planned', rating:'4', tag:'aventura', search:'MISTÉ'}, 'updated', names))
      .toEqual([first]);
    expect(filterShelf(all, {...defaults, status:'abandoned', search:'estud'}, 'updated', names)).toEqual([second]);
    expect(filterShelf(all, {...defaults, rating:'0'}, 'updated', names)).toEqual([legacy]);
    expect(filterShelf(all, {...defaults, rating:'5', status:'planned'}, 'updated', names)).toEqual([]);
  });

  it('preserva fixados ao ordenar pela nota e mantém a lista original', () => {
    expect(filterShelf(all, defaults, 'rating', names)).toEqual([legacy, second, first]);
    expect(all).toEqual([first, second, legacy]);
  });

  it('apresenta as cinco estrelas, limpeza da nota, tags e filtros acessíveis', () => {
    const fields = renderToStaticMarkup(<ReadingFields rating={4} tags="Aventura" onRate={vi.fn()} onTags={vi.fn()}/>);
    expect(fields.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(fields.match(/aria-pressed="false"/g)).toHaveLength(4);
    expect(fields).toContain('Limpar avaliação');
    expect(fields).toContain('Aventura');
    const filters = renderToStaticMarkup(<ReadingFilters status="planned" tag="aventura" rating="0"
      tags={listTags(all)} onStatus={vi.fn()} onRating={vi.fn()} onTag={vi.fn()} reset={vi.fn()}/>);
    for (const label of ['Quero ler', 'Sem nota', 'Aventura', 'Limpar filtros']) expect(filters).toContain(label);
  });
});
