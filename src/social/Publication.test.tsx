import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Publication } from './Publication';
import { ShelfCard } from './Shelves';
import { parseShelf, publish, type Shelf } from './sharing';
import { socialRequest } from './login';

vi.mock('./login', () => {
  const session = { email: 'teste@example.org' };
  return { snapshot: () => session, socialRequest: vi.fn() };
});

const copy = { title: 'Exemplo', items: [{ title: 'Livro', url: 'https://example.org/' }] };
const row: Shelf = {
  ...copy, count: 1, revision: 2, id: 'a'.repeat(36), mine: true, readers: [], pending: false,
};

function form(recipient?: string) {
  return renderToStaticMarkup(<Publication recipient={recipient} copy={copy}
    busy={false} setBusy={vi.fn()} onSuccess={vi.fn()}/>);
}

describe('audiência de publicações', () => {
  beforeEach(() => {
    vi.mocked(socialRequest).mockReset().mockResolvedValue(true);
  });

  it('começa em pessoas específicas e exige confirmação', () => {
    const html = form();
    expect(html).toContain('Pessoas específicas');
    expect(html).toContain('Escolher amigos');
    expect(html).toContain('type="checkbox"');
    expect(html).toContain('disabled=""');
  });

  it('fixa um único amigo em convites feitos pelo perfil', () => {
    const html = form('@Ana_1');
    expect(html).toContain('somente com @ana_1');
    expect(html).not.toContain('Escolher amigos');
    expect(html).not.toContain('Visibilidade da coleção');
    expect(html).not.toContain('textarea');
    expect(html).toContain('disabled=""');
    expect(form('@ana_1, @outra')).toContain('Confira o perfil do destinatário');
  });

  it('preserva os convites individuais e usa só o identificador do amigo', async () => {
    await publish('@ana_1', copy);
    expect(socialRequest).toHaveBeenCalledWith('shelf_publish', {
      shelf: null, expected: null, name: copy.title, entries: copy.items, targets: [{ handle: 'ana_1' }],
    });
  });

  it.each(['private','friends','public'] as const)('cria e atualiza %s sem enviar leitores', async visibility => {
    const payload = { name: copy.title, entries: copy.items, visibility };
    await publish('', copy, undefined, visibility);
    expect(socialRequest).toHaveBeenCalledWith('shelf_create', payload);
    await publish('', copy, { ...row, visibility });
    expect(socialRequest).toHaveBeenCalledWith('shelf_update', {
      ...payload, shelf: row.id, expected: row.revision,
    });
    await expect(publish('@ana_1', copy, undefined, visibility)).rejects.toThrow();
    expect(socialRequest).toHaveBeenCalledTimes(2);
  });

  it('oculta gestão e comentários privados na prévia de perfil', () => {
    const html = renderToStaticMarkup(<ShelfCard row={{ ...row, visibility: 'public' }} reload={vi.fn()} preview/>);
    expect(html).toContain('Ver links');
    expect(html).not.toContain('Comentários');
    expect(html).not.toContain('Visibilidade e destaque');
    expect(html).not.toContain('Excluir publicação');
    expect(html).not.toContain('Gerenciar leitores');
  });

  it('preserva conversas legadas e rejeita audiência desconhecida', () => {
    const html = renderToStaticMarkup(<ShelfCard row={row} reload={vi.fn()}/>);
    expect(html).toContain('Comentários');
    expect(html).toContain('Gerenciar leitores');
    expect(() => parseShelf({ ...row, visibility: 'unknown' } as unknown as Shelf)).toThrow('Visibilidade');
  });
});
