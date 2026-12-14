import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getInteractions, setInteraction } from './interactionApi';
import { socialRequest } from './login';

vi.mock('./login', () => ({ socialRequest: vi.fn() }));

const id = '08197ff2-d165-49fc-abf0-a91463d5e483';
const other = id.slice(0, -1) + '4';
const row = { shelf_id: id, liked: true, favorited: true, following: true, likes: 1, followers: 2 };
const request = vi.mocked(socialRequest);

describe('Interações com estantes públicas', () => {
  beforeEach(() => request.mockReset());

  it('consulta em lote apenas IDs únicos, aceita revogações e descarta campos extras', async () => {
    request.mockResolvedValueOnce([{...row, email:'privado@example.org'}]);
    expect(await getInteractions([id, id, other])).toEqual([row]);
    expect(request).toHaveBeenCalledWith('social_interactions', {shelf_ids:[id, other]});
  });

  it('evita chamadas vazias, inválidas ou acima do limite', async () => {
    expect(await getInteractions([])).toEqual([]);
    await expect(getInteractions([id, 'inválido'])).rejects.toThrow();
    await expect(getInteractions(Array(101).fill(id))).rejects.toThrow();
    await expect(setInteraction('', 'like', true)).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
  });

  it('recusa respostas ambíguas ou incompatíveis com as contagens', async () => {
    for (const invalid of [
      null, {}, [row, row], [null], [{...row, shelf_id:'outro'}], [{...row, liked:1}],
      [{...row, likes:0}], [{...row, followers:0}], [{...row, followers:1.5}],
    ]) {
      request.mockResolvedValueOnce(invalid);
      await expect(getInteractions([id, other])).rejects.toThrow();
    }
  });

  it.each(['like','favorite','follow'] as const)('salva %s somente após confirmação', async action => {
    request.mockResolvedValueOnce(row);
    expect(await setInteraction(id, action, true)).toEqual(row);
    expect(request).toHaveBeenCalledWith('social_set_interaction', {shelf_id:id, action, enabled:true});
    for (const invalid of [row, null, {...row, shelf_id:other}]) {
      request.mockResolvedValueOnce(invalid);
      await expect(setInteraction(id, action, false)).rejects.toThrow();
    }
  });
});
