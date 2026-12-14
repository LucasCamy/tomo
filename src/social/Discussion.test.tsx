import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { Discussion } from './Discussion';
import { DiscussionBody } from './DiscussionBody';
import { changeDiscussion, groupComments, type Comment } from './discussionApi';
import { socialRequest } from './login';

vi.mock('./login', () => ({ socialRequest: vi.fn() }));

const row = {
  title: 'Teste', revision: 9, mine: true, readers: [], pending: false, id: 'a', count: 1,
  items: [{ title: 'Obra de teste', url: 'https://example.org/' }],
};

describe('conversas privadas', () => {
  it('oculta spoilers na conversa e na moderação sem inserir o texto no HTML', () => {
    const hidden = renderToStaticMarkup(<DiscussionBody body="segredo" spoiler />);
    expect(hidden).not.toContain('segredo');
    expect(hidden).toContain('Mostrar spoiler');
    expect(renderToStaticMarkup(<DiscussionBody body="<b>texto</b>" />)).toContain('&lt;b&gt;texto&lt;/b&gt;');
  });

  it('diferencia a conversa geral, o primeiro item e um item indisponível', () => {
    function markup(initialItem?: number | null) {
      return renderToStaticMarkup(<Discussion row={row} initialItem={initialItem} />);
    }
    expect(markup()).not.toContain('Atualizar conversa');
    expect(markup(2)).not.toContain('Atualizar conversa');
    expect(markup(null)).toContain('Toda a estante');
    expect(markup(0)).toContain('1. Obra de teste');
  });

  it('agrupa as respostas e preserva as de comentários que saíram da lista', () => {
    const comment = (id: string, parent: string | null) => ({ id, parent } as Comment);
    const root = comment('a', null), reply = comment('b', 'a'), orphan = comment('c', 'd');
    expect(groupComments([root, orphan, reply])).toEqual([
      { root, replies: [reply] }, { root: orphan, replies: [] },
    ]);
  });

  it('envia só a referência da conversa e trata ações sem confirmação', async () => {
    const topic = { shelf: row.id, revision: row.revision, item: 0 };
    vi.mocked(socialRequest).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await changeDiscussion(topic, { action: 'add', target: null, body: 'Texto', spoiler: true });
    expect(socialRequest).toHaveBeenCalledWith('discussion_action', {
      shelf: 'a', revision: 9, item: 0, action: 'add', target: null, body: 'Texto', spoiler: true,
    });
    await expect(changeDiscussion(topic, { action: 'report', target: 'b', body: 'spam' })).rejects.toThrow('denúncia');
  });
});
