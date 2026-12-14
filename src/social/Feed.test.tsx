import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Feed, FeedCard } from './Feed';
import { loadFeed, type FeedItem } from './feedApi';
import { socialRequest } from './login';

vi.mock('./login', () => ({ socialRequest: vi.fn() }));

const item: FeedItem = {
  id: '96705ba6-31e3-46ae-aa76-d9ea9b24c7cf',
  title: 'Novidades', count: 1, featured: true, visibility: 'public',
  owner: { name: 'Ana', handle: 'ana', avatar: 'book' },
  activity: 'published', occurredAt: '2026-12-14T00:01:02.323591+00:00',
};
const request = vi.mocked(socialRequest);
const fullPage = Array.from({length: 12}, (_, i) => ({
  ...item, id: item.id.slice(0, -2) + String(i).padStart(2, '0'),
}));

describe('Feed', () => {
  beforeEach(() => { request.mockReset(); });

  it('envia apenas seção e página e aceita atualização para amigos', async () => {
    const update = { ...item, activity: 'updated', visibility: 'friends' };
    request.mockResolvedValueOnce({ items: [update], more: false });
    expect(await loadFeed('friends', 2)).toEqual({items: [update], more: false});
    expect(request).toHaveBeenCalledWith('social_feed', { section: 'friends', page: 2 });
  });

  it('exibe recomendações sem guardar URLs, emails ou campos extras', async () => {
    const raw = { ...item, items: ['https://example.org/'], owner: { ...item.owner, email: 'ana@example.org' } };
    request.mockResolvedValueOnce({items: [raw], more: false});
    expect(await loadFeed('recommended', 0)).toEqual({items: [item], more: false});
    expect(request).toHaveBeenCalledWith('social_feed', { section: 'recommended', page: 0 });
  });

  it.each(['following', 'favorites'] as const)('aceita apenas estantes públicas em %s', async section => {
    request.mockResolvedValueOnce({items:[item], more:false});
    expect(await loadFeed(section, 1)).toEqual({items:[item], more:false});
    expect(request).toHaveBeenCalledWith('social_feed', {section, page:1});
    request.mockResolvedValueOnce({items:[{...item, visibility:'friends'}], more:false});
    await expect(loadFeed(section, 0)).rejects.toThrow();
  });

  it('recusa estantes privadas ou por convite e recomendações exclusivas de amigos', async () => {
    for (const visibility of ['private', 'specific', 'friends', undefined]) {
      request.mockResolvedValueOnce({items: [{ ...item, visibility }], more: false});
      await expect(loadFeed('recommended', 0)).rejects.toThrow();
    }
    request.mockResolvedValueOnce({items: [{ ...item, visibility: 'specific' }], more: false});
    await expect(loadFeed('friends', 0)).rejects.toThrow();
  });

  it('recusa ações desconhecidas, datas inválidas ou resumos inconsistentes', async () => {
    for (const invalid of [
      { activity: 'comment' }, { occurredAt: undefined }, { occurredAt: 'ontem' },
      { occurredAt: '2026-13-15T00:00:00Z' }, { count: 0 }, { owner: { ...item.owner, avatar: 'https://example.org' } },
    ]) {
      request.mockResolvedValueOnce({items: [{ ...item, ...invalid }], more: false});
      await expect(loadFeed('friends', 0)).rejects.toThrow();
    }
  });

  it('preserva a ordem e valida os limites das páginas', async () => {
    for (const page of [-1, 0.25, 100, NaN]) await expect(loadFeed('friends', page)).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
    request.mockResolvedValueOnce({ items: fullPage, more: true });
    expect((await loadFeed('recommended', 0)).items).toEqual(fullPage);
    for (const invalid of [
      null, {}, { items: fullPage, more: true }, { items: [item, item], more: false },
      { items: [...fullPage, item], more: false }, { items: [], more: 'não' },
    ]) {
      request.mockResolvedValueOnce(invalid);
      await expect(loadFeed('friends', 99)).rejects.toThrow();
    }
  });

  it('não inventa datas para estantes antigas e diferencia atividades e públicos', async () => {
    request.mockResolvedValueOnce({items: [{...item, occurredAt: null}], more: false});
    const [old] = (await loadFeed('friends', 0)).items;
    const html = renderToStaticMarkup(<FeedCard item={old} visit={vi.fn()}/>);
    expect(html).not.toContain('<time');
    expect(html).toContain('Publicou');
    expect(html).toContain('Pública');
    expect(html).toContain('Destaque do autor');
    expect(html).toContain('Ver perfil de @ana');
    expect(html).toContain('Abrir estante Novidades');
    const update = renderToStaticMarkup(<FeedCard visit={vi.fn()}
      item={{...item, activity:'updated', visibility:'friends', featured:false}}/>);
    expect(update).toContain('Atualizou');
    expect(update).toContain('Para amigos');
    expect(update).toContain('<time');
    expect(update).not.toContain('Destaque do autor');
  });

  it('oculta o conteúdo ao navegar para um perfil', () => {
    expect(renderToStaticMarkup(<Feed active={false} openProfile={vi.fn()}/>)).toBe('');
    const html = renderToStaticMarkup(<Feed active openProfile={vi.fn()}/>);
    expect(html).toContain('Atividades');
    expect(html).toContain('Seguindo');
    expect(html).toContain('Favoritas');
    expect(html).toContain('Recomendações');
    expect(html).toContain('Carregando feed');
  });
});
