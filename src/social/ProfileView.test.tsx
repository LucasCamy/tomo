import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { socialRequest } from './login';
import { editProfile, loadProfile, prepareAvatar, profileShelves, setVisibility, type ProfileShelf } from './profileApi';
import { ProfileAvatar } from './ProfileView';
import { ShelfCard } from './Shelves';

vi.mock('./login', () => ({ socialRequest: vi.fn() }));

const profile = { name: 'Ana', handle: 'ana', avatar: 'cat', bio: 'Leituras', friendCount: 1 };
const shelf: ProfileShelf = {
  title: 'Publicação', id: '3f410094-fdb9-4218-8461-ab4216a6a214',
  mine: false, pending: false, readers: [], revision: 3, count: 1,
  items: [{ title: 'Exemplo', url: 'https://example.org/' }],
  visibility: 'public', direction: 'published', featured: false, owner: profile,
};

describe('perfis do Tomo', () => {
  const request = vi.mocked(socialRequest);
  beforeEach(() => { request.mockReset(); });

  it('abre os links apenas ao navegar para uma estante específica em Explorar', () => {
    const selected = renderToStaticMarkup(<ShelfCard row={shelf} reload={vi.fn()} expandLinks />);
    const regular = renderToStaticMarkup(<ShelfCard row={shelf} reload={vi.fn()} />);
    expect(selected).toContain('<details open=""><summary>Ver links');
    expect(regular).toContain('<details><summary>Ver links');
  });

  it('solicita o @ exato e preserva a direção dos compartilhamentos', async () => {
    const pending = { ...shelf, visibility: 'specific', direction: 'received', pending: true };
    const sent = { ...shelf, visibility: 'specific', direction: 'sent', mine: true, owner: null };
    request.mockResolvedValueOnce({ profile, relation: 'friend', shelves: [pending, sent, shelf] });
    const { shelves } = await loadProfile(' @Ana ');
    expect(request).toHaveBeenCalledWith('profile_view', { handle: 'ana' });
    expect(profileShelves(shelves, 'received')[0].items).toEqual([]);
    expect(profileShelves(shelves, 'sent')).toEqual([sent]);
    expect(profileShelves(shelves, 'public')).toEqual([shelf]);
  });

  it('restringe a prévia pública e ordena destaques antes das demais publicações', () => {
    const featured = { ...shelf, featured: true };
    expect(profileShelves([shelf, { ...shelf, visibility: 'friends' }, featured,
      { ...shelf, visibility: 'private' }, { ...shelf, direction: 'sent' }], 'public')).toEqual([featured, shelf]);
  });

  it('oculta os controles de proprietário e os leitores na prévia', () => {
    const row = { ...shelf, mine: true, readers: [{ id: '1', hint: 'destinatário', pending: false }] };
    const html = renderToStaticMarkup(<ShelfCard row={row} reload={() => {}} preview />);
    expect(html).toContain('Exemplo');
    expect(html).not.toMatch(/destinatário|Excluir publicação|Visibilidade e destaque|Gerenciar leitores/);
  });

  it.each([
    null,
    { ...profile, avatar: 'https://example.org/foto.jpg' },
    { ...profile, avatar: 'data:image/svg+xml;base64,AAAA' },
    { ...profile, bio: 'a'.repeat(161) },
    { ...profile, handle: 'bia' },
  ])('recusa o perfil inválido ou indisponível %#', async invalid => {
    request.mockResolvedValueOnce({ profile: invalid, relation: 'friend', shelves: [] });
    await expect(loadProfile('ana')).rejects.toThrow('Perfil indisponível');
  });

  it('rejeita links inseguros e acesso indevido a publicações privadas', async () => {
    for (const row of [{ ...shelf, items: [{ title: 'Exemplo', url: 'javascript:alert(1)' }] },
      { ...shelf, visibility: 'friends' }, { ...shelf, visibility: 'private' },
      { ...shelf, owner: { name: 'Bia', handle: 'bia' } }]) {
      request.mockResolvedValueOnce({ profile, relation: 'none', shelves: [row] });
      await expect(loadProfile('ana')).rejects.toThrow();
    }
  });

  it('não carrega fotos externas nem aceita enviar dados arbitrários', async () => {
    const avatar = 'https://example.org/foto.jpg';
    expect(renderToStaticMarkup(<ProfileAvatar name="Ana" avatar={avatar}/>)).not.toContain('<img');
    await expect(editProfile('texto', avatar)).rejects.toThrow();
    await expect(prepareAvatar({ type: 'image/svg+xml', size: 1 } as File)).rejects.toThrow();
    await expect(prepareAvatar({ type: 'image/png', size: 6 * 1024 * 1024 } as File)).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
  });

  it('envia só os dados editados ou a referência versionada da publicação', async () => {
    request.mockResolvedValueOnce(true).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await editProfile(' Leio livros ', 'book');
    expect(request).toHaveBeenCalledWith('profile_edit', { bio: 'Leio livros', avatar: 'book' });
    await setVisibility(shelf, 'public', true);
    expect(request).toHaveBeenCalledWith('shelf_visibility', {
      shelf: shelf.id, revision: 3, visibility: 'public', featured: true,
    });
    await expect(setVisibility(shelf, 'private', false)).rejects.toThrow('Atualize');
  });
});
