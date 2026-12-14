import { beforeEach, describe, expect, it, vi } from 'vitest';
import { explore, exploreTermError } from './exploreApi';
import { socialRequest } from './login';

vi.mock('./login', () => ({ socialRequest: vi.fn() }));

const person = { name: 'Ana', handle: 'ana', avatar: 'book' };
const shelf = {
  id: '96705ba6-31e3-46ae-aa76-d9ea9b24c7cf',
  title: 'Livros', owner: person, count: 2, featured: true,
};
const request = vi.mocked(socialRequest);

describe('Explorar', () => {
  beforeEach(() => { request.mockReset(); });

  it('consulta perfis por @usuário e mantém só os campos de apresentação', async () => {
    request.mockResolvedValueOnce({ items: [{ ...person, email: 'ana@example.org' }], more: false });
    const result = await explore('people', '  @Ana  ', 0);
    expect(request).toHaveBeenCalledWith('social_explore', { section: 'people', term: '@Ana', page: 0 });
    expect(result).toEqual({ items: [person], more: false });
  });

  it('descobre publicações sem termo e descarta dados alheios ao resumo', async () => {
    request.mockResolvedValueOnce({ items: [{ ...shelf, items: ['https://example.org/'] }], more: false });
    const result = await explore('shelves', '  ', 0);
    expect(request).toHaveBeenCalledWith('social_explore', { section: 'shelves', term: '', page: 0 });
    expect(result).toEqual({ items: [shelf], more: false });
  });

  it('preserva o filtro e a ordem na paginação', async () => {
    const items = Array.from({ length: 12 }, (_, i) => ({ ...person, handle: 'ana_' + i, avatar: '' }));
    request.mockResolvedValueOnce({ items, more: true });
    expect(await explore('people', 'ana_', 1)).toEqual({ items, more: true });
    expect(request).toHaveBeenCalledWith('social_explore', { section: 'people', term: 'ana_', page: 1 });
    request.mockResolvedValueOnce({ items: [], more: false });
    expect(await explore('people', 'ana_', 99)).toEqual({ items: [], more: false });
  });

  it('valida os limites antes da chamada e conta caracteres Unicode', async () => {
    expect(exploreTermError('people', '𐐀𐐀')).toBe('');
    expect(exploreTermError('shelves', 'á'.repeat(80))).toBe('');
    for (const term of ['', ' @a ', 'a', 'abc\ndef', 'á'.repeat(81)]) {
      await expect(explore('people', term, 0)).rejects.toThrow();
    }
    await expect(explore('shelves', '@', 0)).rejects.toThrow();
    for (const page of [-1, 100, NaN, 1.5]) await expect(explore('people', 'ana', page)).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
  });

  it('rejeita páginas inconsistentes ou duplicadas', async () => {
    const items = Array.from({ length: 12 }, (_, i) => ({ ...person, handle: 'ana_' + i }));
    for (const data of [null, {}, { items, more: 'sim' }, { items: [], more: true },
      { items, more: true }, { items: [...items, person], more: false }, { items: [person, person], more: false }]) {
      request.mockResolvedValueOnce(data);
      await expect(explore('people', 'ana', 99)).rejects.toThrow('resultados');
    }
  });

  it('recusa nomes, identificadores e avatares inconsistentes, inclusive no autor da publicação', async () => {
    for (const owner of [null, { ...person, name: '' }, { ...person, handle: 'x' },
      { ...person, avatar: 'data:image/jpeg;base64,AAAA' }, { ...person, avatar: 'https://example.org/' }]) {
      request.mockResolvedValueOnce({ items: [owner], more: false });
      await expect(explore('people', 'ana', 0)).rejects.toThrow('resultados');
      request.mockResolvedValueOnce({ items: [{ ...shelf, owner }], more: false });
      await expect(explore('shelves', '', 0)).rejects.toThrow('resultados');
    }
  });

  it('recusa resumos de publicação malformados', async () => {
    for (const invalid of [{ title: ' ' }, { id: 'abc' }, { count: 0 }, { count: 1.2 }, { featured: 1 }]) {
      request.mockResolvedValueOnce({ items: [{ ...shelf, ...invalid }], more: false });
      await expect(explore('shelves', '', 0)).rejects.toThrow('resultados');
    }
  });
});
