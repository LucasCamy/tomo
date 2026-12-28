import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { LinkedContext } from './LinkedShelves';
import { SharedWork } from './SharedWork';
import type { Shelf } from './sharing';

const url = 'https://example.org/kingdom';
const row: Shelf = {
  id:'4824fd44-a7e0-4862-9d38-96f76eae0afe', mine:false, pending:false, revision:1,
  visibility:'specific',title:'Theo',count:1,items:[{title:'Kingdom',url}],readers:[],
};

function render(count = 0, inline = false, patch: Partial<Shelf> = {}) {
  const copies = new Map([[url,Array.from({length:count},(_,i) => ({
    id:'item-' + i,tabId:'tab-' + i,tabName:'Favoritos',title:'Nome particular',
  }))]]);
  return renderToStaticMarkup(<LinkedContext.Provider value={{
    session:{},tabs:[],items:[],copies,goToCopy:vi.fn(),viewProfile:vi.fn(),open:vi.fn(),opening:'',refresh:vi.fn(),error:'',
  }}>
    <SharedWork row={{...row,...patch}} index={0} reload={vi.fn()} inline={inline} fresh/>
  </LinkedContext.Provider>);
}

describe('Obras compartilhadas', () => {
  it('oferece apenas abrir e salvar no cartão de uma obra nova', () => {
    const card = render();
    expect(card).toContain('Nova');
    expect(card).toContain('Abrir');
    expect(card).toContain('Salvar na minha estante');
    expect(card.match(/<button/g)).toHaveLength(2);
    expect(card).not.toMatch(/Já salvo|Minha leitura|status-badge|progress-step|pin-btn|Editar|Excluir/);
  });
  it.each([false,true])('identifica cópias sem expor o título particular (lista %s)', inline => {
    const one = render(1,inline);
    expect(one).toContain('Já salvo');
    expect(one).toContain('Minha cópia de Kingdom');
    expect(one).toContain('Salvar em outra aba');
    expect(one).not.toContain('Nome particular');
    expect(render(2,inline)).toContain('Minhas cópias de Kingdom');
  });
  it('não oferece o cartão a quem está sem acesso ou gerencia a publicação', () => {
    expect(render(1,false,{pending:true})).toBe('');
    expect(render(1,false,{mine:true})).toBe('');
    expect(render(1,false,{visibility:'private'})).toBe('');
  });
});
