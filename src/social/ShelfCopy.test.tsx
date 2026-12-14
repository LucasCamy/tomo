import { beforeEach, describe, expect, it, vi } from 'vitest';
import { snapshot, socialRequest } from './login';
import { checkCopyAccess } from './ShelfCopy';
import type { Shelf } from './sharing';

vi.mock('./login', () => ({ socialRequest: vi.fn(), snapshot: vi.fn() }));

const session = { email: 'leitor@example.org' };
const profile = { handle: 'ana', name: 'Ana', bio: '', avatar: 'cat', friendCount: 1 };
const row: Shelf = {
  id: '3f410094-fdb9-4218-8461-ab4216a6a214', owner: profile, title: 'Leituras',
  revision: 1, count: 1, pending: false, mine: false, readers: [], visibility: 'specific',
  items: [{ title: 'Teste', url: 'https://example.org/' }],
};
const request = vi.mocked(socialRequest);

describe('Confirmação de acesso antes da cópia', () => {
  beforeEach(() => {
    vi.mocked(snapshot).mockReset().mockReturnValue(session);
    request.mockReset();
  });

  it('consulta os convites sem enviar dados da aba local', async () => {
    request.mockResolvedValue([row]);
    expect(await checkCopyAccess(row, session)).toBe(true);
    expect(request).toHaveBeenCalledWith('shelf_list', {});
  });

  it.each(['public', 'friends'] as const)('revalida a coleção %s pelo perfil', async visibility => {
    const copy = { ...row, visibility, direction: 'published' as const, featured: false };
    request.mockResolvedValue({ profile, relation: 'friend', shelves: [copy] });
    expect(await checkCopyAccess(copy, session)).toBe(true);
    expect(request).toHaveBeenCalledWith('profile_view', { handle: profile.handle });
  });

  it.each([
    [],
    [{ ...row, pending: true }],
    [{ ...row, mine: true }],
    [{ ...row, revision: 2 }],
    [{ ...row, visibility: 'friends' }],
    [{ ...row, items: [{ title: 'Teste', url: 'https://example.org/outro' }] }],
  ].map(rows => ({ rows })))('impede salvar se a publicação ou o acesso mudar %#', async ({ rows }) => {
    request.mockResolvedValue(rows);
    expect(await checkCopyAccess(row, session)).toBe(false);
  });

  it('cancela se a sessão mudar antes ou durante a validação, mesmo com o mesmo e-mail', async () => {
    expect(await checkCopyAccess(row, { ...session })).toBe(false);
    expect(request).not.toHaveBeenCalled();
    request.mockImplementationOnce(async () => {
      vi.mocked(snapshot).mockReturnValue({ ...session });
      return [row];
    });
    expect(await checkCopyAccess(row, session)).toBe(false);
  });
});
