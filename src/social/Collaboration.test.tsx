import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Shelf } from './sharing';
import { applyChange, loadTeam, type Team, type TeamEvent } from './teamApi';
import { socialRequest } from './login';
import { TeamDialog, TeamPanel } from './Collaboration';
import { ShelfCard } from './Shelves';

vi.mock('./login', () => ({ socialRequest: vi.fn() }));
const request = vi.mocked(socialRequest);
const id = 'c566435c-fde7-4112-a0bb-c0d076376cb8';
const reader = {id:id.slice(0,-1)+'9', hint:'@ana', pending:false};
const row: Shelf = {
  id, mine:true, revision:3, title:'Coleção', count:2, visibility:'specific', readers:[reader], pending:false,
  items:[{title:'Um',url:'https://example.org/1'}, {title:'Dois',url:'https://example.org/2'}],
};
const removed = {title:'Três',url:'https://example.org/3'};
const event: TeamEvent = {
  id:id.slice(0,-1)+'0', actor:'ana', at:'2026-12-14T01:03:45.000Z', action:'remove', title:removed.title, removed,
};
const team: Team = {revision:3, editors:[], role:'owner', authors:['ana',null], history:[event]};
const received = {...row, mine:false, readers:[]};

describe('Colaboração', () => {
  beforeEach(() => request.mockReset());

  it('consulta autores e eventos somente em publicações para pessoas específicas já aceitas', async () => {
    for (const shelf of [{...row,pending:true}, {...row,visibility:'friends' as const}, {...row,visibility:'public' as const}]) {
      await expect(loadTeam(shelf)).rejects.toThrow();
      expect(renderToStaticMarkup(<ShelfCard row={shelf} reload={vi.fn()}/>)).not.toContain('Colaboração');
    }
    expect(request).not.toHaveBeenCalled();
    request.mockResolvedValueOnce(team);
    expect(await loadTeam(row)).toEqual(team);
    expect(request).toHaveBeenCalledWith('shelf_team',{shelf:id});
  });

  it('recusa revisões divergentes, excesso de histórico, autoria inconsistente e exposição a leitores', async () => {
    for (const bad of [
      null, {...team, revision:4}, {...team,authors:['ana']}, {...team,authors:['@ana',null]},
      {...team,editors:[id]}, {...team,history:[event,event]}, {...team,history:Array(51).fill(event)},
      {...team,history:[{...event,removed:{title:'teste',url:'javascript:alert(1)'}}]},
    ]) {
      request.mockResolvedValueOnce(bad);
      await expect(loadTeam(row)).rejects.toThrow();
    }
    for (const role of ['reader','editor']) {
      request.mockResolvedValueOnce({...team,role});
      await expect(loadTeam(received)).rejects.toThrow();
    }
  });

  it.each(['owner','reader','editor'] as const)('limita ações conforme o papel %s', role => {
    const data = role === 'owner' ? team : {...team,role,history:[{...event,title:null,removed:null}]};
    const html = renderToStaticMarkup(<TeamPanel row={role === 'owner' ? row : received} team={data} choose={vi.fn()}/>);
    expect(html).toContain('Adicionado por @ana');
    expect(html).toContain('Autoria indisponível');
    for (const action of ['Adicionar link','Editar link Um','Remover link Dois']) {
      expect(html.includes(action)).toBe(role !== 'reader');
    }
    for (const action of ['Tornar editor','Restaurar','Três']) expect(html.includes(action)).toBe(role === 'owner');
  });

  it('preserva a revisão original na confirmação e impede remover outro item após uma atualização', async () => {
    const updated = {...row,revision:4,items:[...row.items].reverse()};
    const html = renderToStaticMarkup(<TeamDialog row={updated} team={{...team,revision:4}}
      draft={{change:{action:'remove',index:0},revision:3,item:row.items[0]}} close={vi.fn()}/>);
    expect(html).toContain('A versão ou sua permissão mudou');
    expect(html).toContain('https://example.org/1');
    expect(html).not.toContain('https://example.org/2');
    expect(html).toMatch(/disabled="">[\s\S]*Confirmar alteração/);
    await expect(applyChange(updated,team,{action:'remove',index:0})).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
  });

  it('envia só a alteração confirmada e sua versão ou o ID de recuperação', async () => {
    request.mockResolvedValue(true);
    const editor = {...team,role:'editor' as const};
    await applyChange(received,editor,{action:'edit',index:1},{...removed, title:' Três '});
    expect(request).toHaveBeenCalledWith('shelf_change',{
      action:'edit', shelf:id, expected:3, position_index:1, entry:removed, recovery:null,
    });
    await applyChange(row,team,{action:'restore',event});
    expect(request).toHaveBeenCalledWith('shelf_change',{
      action:'restore', shelf:id, expected:3, position_index:null, entry:null, recovery:event.id,
    });
    await applyChange(row,team,{action:'permission',reader,enabled:true});
    expect(request).toHaveBeenCalledWith('shelf_editor',{shelf:id,invitation:reader.id,enabled:true});
  });

  it('protege o último link, valida URLs e nunca anuncia sucesso sem confirmação', async () => {
    const one = {...row,items:[row.items[0]],count:1};
    await expect(applyChange(one,team,{action:'remove',index:0})).rejects.toThrow();
    await expect(applyChange(row,team,{action:'add'},row.items[0])).rejects.toThrow('já está');
    await expect(applyChange(row,team,{action:'add'},{...removed,url:'https://example.org/?token=x'})).rejects.toThrow();
    await expect(applyChange(received,{...team,role:'editor'},{action:'restore',event})).rejects.toThrow();
    await expect(applyChange(received,{...team,role:'reader'},{action:'add'},removed)).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
    request.mockResolvedValueOnce(false);
    await expect(applyChange(row,team,{action:'add'},removed)).rejects.toThrow('não confirmada');
  });
});
