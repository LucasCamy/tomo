import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { socialRequest } from './login';
import { editProfile, loadProfile, preparePhoto, publicWorks, profileShelves, setVisibility, type ProfileShelf } from './profileApi';
import { ProfileAvatar, EditDetails, FavoriteWorks } from './ProfileShowcase';
import { ShelfCard } from './Shelves';

vi.mock('./login', () => ({ socialRequest: vi.fn(), snapshot: () => ({ email: 'leitor@example.org' }) }));

const profile = { name: 'Ana', handle: 'ana', avatar: 'cat', bio: 'Leituras', friendCount: 1 };
const showcase = {
  ...profile, accent:'blue' as const, banner:'', showStats:false, favorites:[], stats:null,
};
const shelf: ProfileShelf = {
  title: 'Publicação', id: '3f410094-fdb9-4218-8461-ab4216a6a214',
  mine: false, pending: false, readers: [], revision: 3, count: 1,
  items: [{ title: 'Exemplo', url: 'https://example.org/' }],
  visibility: 'public', direction: 'published', featured: false, owner: profile,
};

describe('perfis do Tomo', () => {
  const request = vi.mocked(socialRequest);
  beforeEach(() => { request.mockReset(); });

  it('oferece cópia apenas para publicações alheias disponíveis e convites aceitos', () => {
    function card(patch: Partial<ProfileShelf>, preview = false) {
      return renderToStaticMarkup(<ShelfCard row={{ ...shelf, ...patch }} reload={vi.fn()} preview={preview}/>);
    }
    const copy = 'Salvar uma cópia';
    expect(card({})).toContain(copy);
    expect(card({ visibility: 'friends' })).toContain(copy);
    expect(card({ visibility: 'specific', direction: 'received' })).toContain(copy);
    expect(card({ visibility: 'specific', pending: true, direction: 'received' })).not.toContain(copy);
    expect(card({ mine: true })).not.toContain(copy);
    expect(card({ items: [], count: 0 })).not.toContain(copy);
    expect(card({}, true)).not.toContain(copy);
  });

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
    await expect(editProfile({...showcase, avatar}, [])).rejects.toThrow();
    await expect(preparePhoto({ type: 'image/svg+xml', size: 1 } as File, 'avatar')).rejects.toThrow();
    await expect(preparePhoto({ type: 'image/png', size: 6 * 1024 * 1024 } as File, 'banner')).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
  });

  it('mostra apenas obras públicas disponíveis e estatísticas optativas', async () => {
    const favorites = [{shelf:shelf.id, ...shelf.items[0]}];
    const stats = { shelves:1, works:1, likes:2 };
    for (const showStats of [true,false]) {
      request.mockResolvedValueOnce({profile:{...showcase, showStats, stats, favorites}, relation:'friend', shelves:[shelf]});
      const data = await loadProfile('ana');
      expect(data.profile.stats).toEqual(showStats ? stats : null);
      expect(renderToStaticMarkup(<FavoriteWorks favorites={data.profile.favorites}/>)).toContain('rel="noopener noreferrer"');
    }
    const duplicate = {...shelf.items[0],title:'Segundo nome'};
    expect([...publicWorks([{...shelf, items:[...shelf.items, duplicate]}]).values()]).toEqual(favorites);
  });

  it('recusa destaques privados, de terceiros, duplicados ou inválidos', async () => {
    const work = {shelf:shelf.id, ...shelf.items[0]};
    const details = {...showcase, favorites:[work]};
    await expect(editProfile(details, [shelf])).rejects.toThrow();
    await expect(editProfile(details, [{...shelf, mine:true, visibility:'private'}])).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
    for (const patch of [{favorites:[work,work]}, {favorites:[{...work, url:'javascript:alert(1)'}]},
      {favorites:[{...work,title:'Outro'}]}, {accent:'constructor'}, {banner:'https://example.org/'},
      {showStats:true, stats:{shelves:1,works:1,likes:-1}}]) {
      request.mockResolvedValueOnce({profile:{...showcase,...patch}, relation:'friend', shelves:[shelf]});
      await expect(loadProfile('ana')).rejects.toThrow('Perfil indisponível');
    }
  });

  it('oferece edição de cor, banner e obras sem incluir links privados', () => {
    const hidden = {...shelf, mine:true, visibility:'private' as const, items:[{url:'https://oculto.org/',title:'Oculto'}]};
    const html = renderToStaticMarkup(<EditDetails profile={showcase} done={vi.fn()} shelves={[hidden,{...shelf,mine:true}]}/>);
    expect(html).toContain('Escolher banner');
    expect(html).toContain('Azul');
    expect(html).toContain('Mostrar estatísticas');
    expect(html).toContain('Exemplo');
    expect(html).not.toContain('Oculto');
  });

  it('envia só os dados editados ou a referência versionada da publicação', async () => {
    request.mockResolvedValueOnce(true).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await editProfile({...showcase, bio:' Leio livros ', avatar:'book',
      favorites:[{shelf:shelf.id, ...shelf.items[0]}]}, [{...shelf, mine:true}]);
    expect(request).toHaveBeenCalledWith('profile_showcase', {
      bio:'Leio livros', avatar:'book', banner:'', accent:'blue', show_stats:false,
      favorites:[{shelf:shelf.id, url:shelf.items[0].url}],
    });
    await setVisibility(shelf, 'public', true);
    expect(request).toHaveBeenCalledWith('shelf_visibility', {
      shelf: shelf.id, revision: 3, visibility: 'public', featured: true,
    });
    await expect(setVisibility(shelf, 'private', false)).rejects.toThrow('Atualize');
  });
});
