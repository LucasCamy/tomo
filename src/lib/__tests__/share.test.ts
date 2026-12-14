import { describe, it, expect } from 'vitest';
import { draftFor, replacedEntries, reviewShare, shareText } from '../../social/preview';
import { parseShelf, recipientHash, recipients } from '../../social/sharing';
import { createHash } from 'node:crypto';
import type { CollectionTab, SavedLinkItem } from '../../types/shelf';

const tab: CollectionTab = {id:'private-tab',name:'Livros',icon:'folder',order:0,createdAt:'',updatedAt:''};
const item: SavedLinkItem = {
  id:'private-id', tabId:tab.id, title:'Livro', domain:'example.org', status:'reading', pinned:true,
  url:'https://user:password@example.org/a?token=secret#person', coverImage:'private-image',
  tags:['private-tag'],rating:4,readingHistory:[{at:'2026-12-03T01:00:00.000Z',progress:'private-chapter'}],
  faviconUrl:'private-icon',notes:'private-note',progressLabel:'12',createdAt:'',updatedAt:'',
};

describe('convites privados', () => {
  it('avisa o proprietário sobre contribuições removidas ou renomeadas na substituição', () => {
    const a = {title:'Um', url:'https://example.org/1'};
    const b = {title:'Dois', url:'https://example.org/2'};
    expect(replacedEntries([a,b], [b,a])).toEqual([]);
    expect(replacedEntries([a,a,b], [a,{...b,title:'Novo'}])).toEqual([a,b]);
  });
  it('mistura amigos e e-mails, normaliza nomes e rejeita identificadores inválidos', async () => {
    const result = await recipients('@Ana_1, @ana_1; teste@example.org', 'eu@example.org');
    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({handle: 'ana_1'});
    expect(result[1].target).toBe(await recipientHash('teste@example.org'));
    await expect(recipients('@a.b', 'eu@example.org')).rejects.toThrow('@usuário');
  });
  it('normaliza o e-mail como no banco antes de criar o convite', async () => {
    expect(await recipientHash(' Pilot@Example.ORG ')).toBe(createHash('sha256').update('pilot@example.org').digest('hex'));
    await expect(recipientHash('invalido')).rejects.toThrow();
  });
  it('deduplica destinatários, mascara o e-mail e evita autoconvites',async()=>{
    const result = await recipients('Pessoa@example.org, outra@example.org; pessoa@example.org','me@example.org');
    expect(result).toHaveLength(2);
    expect(JSON.stringify(result)).not.toContain('pessoa@');
    await expect(recipients('me@example.org','me@example.org')).rejects.toThrow();
  });
  it('não mostra endereços antes do aceite e rejeita URLs executáveis', () => {
    const row = {readers:[], revision:1, id:'a'.repeat(36), mine:false, pending:true, title:'Exemplo', count:1,
      items:[{title:'Link',url:'javascript:alert(1)'}]};
    expect(parseShelf(row).items).toEqual([]);
    expect(() => parseShelf({...row,pending:false})).toThrow();
  });
});

describe('prévia local de compartilhamento', () => {
  it('isola a aba e começa sem seleção', () => {
    const draft = draftFor(tab,[item,{...item,tabId:'other'}]);
    expect(draft).toEqual([{title:'Livro',url:'https://example.org/a',selected:false,removed:true}]);
    expect(() => reviewShare(tab.name,draft)).toThrow('Selecione');
  });
  it('permite editar só a cópia e limita os campos', () => {
    const [row] = draftFor(tab,[item]);
    row.selected=true;
    row.title='Novo';
    row.url='https://example.org/b';
    const preview=reviewShare('Coleção',[row,{...row,title:'Oculto',selected:false}]);
    expect(preview).toEqual({title:'Coleção',items:[{title:'Novo',url:'https://example.org/b'}]});
    expect(shareText(preview)).toEqual('Coleção\n\nNovo\nhttps://example.org/b');
    expect(item.title).toBe('Livro');
    expect(item.url).toContain('token=secret');
  });
  it.each(['data:text/plain,hi','javascript:alert(1)','https://a:b@example.org/',
    'https://example.org/?token=other','https://example.org/#secret','foo'])('recusa %s', url => {
    expect(()=>reviewShare('Nome',[{title:'A',url,selected:true,removed:false}])).toThrow('endereço');
  });
  it('recusa títulos vazios, linhas extras e excedentes',()=>{
    const row={...draftFor(tab,[item])[0],selected:true};
    expect(()=>reviewShare(' ',[row])).toThrow('nome');
    expect(()=>reviewShare('Nome',[{...row,title:'a\nb'}])).toThrow('título');
    expect(reviewShare('Nome',Array(51).fill(row)).items).toHaveLength(51);
  });
});
