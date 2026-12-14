import { expect, it } from 'vitest';
import { parseAndValidateBackupJson, reconcileBackupImport } from '../backup';
import { sanitizeHistory, sanitizeRating, sanitizeTags } from '../reading';

it('normaliza notas e etiquetas sem duplicar caixa ou acentos decompostos', () => {
  for (const value of [-1,0,2.1,6,'5',Infinity,null,{},true]) expect(sanitizeRating(value)).toBeUndefined();
  for (const value of [1,2,3,4,5]) expect(sanitizeRating(value)).toBe(value);
  expect(sanitizeTags(' Ficção,  FICÇÃO, , Livro   digital, livro digital, '+'A'.repeat(70)))
    .toEqual(['Ficção','Livro digital','A'.repeat(24)]);
  expect(sanitizeTags([0,'café','Cafe\u0301',null,{}])).toEqual(['café']);
  expect(sanitizeTags(Array.from({ length: 12 }, (_,i) => String(i)))).toHaveLength(10);
  expect(sanitizeTags(['  '])).toBeUndefined();
});

it('mantém até 100 eventos recentes e elimina registros duplicados, vazios ou sem data válida', () => {
  const events = Array.from({ length: 103 }, (_,i)=>({at:new Date(i).toISOString(),progress:String(i)}));
  const input = [null,1,{},...events,events[102],{at:'hoje',progress:'0'},{at:events[100].at,progress:' '}];
  expect(sanitizeHistory(input)).toEqual(events.slice(3).reverse());
});

it.each(['planned','abandoned'])('importa %s sem inventar leituras e preserva o histórico na mesclagem', status => {
  const at = '2026-03-18T11:30:00.000Z';
  const item = { id:'l',url:'https://example.org/',status,progressLabel:'2',updatedAt:at };
  const parse = (extra: object) => parseAndValidateBackupJson(JSON.stringify({
    app:'tomo-extension',schemaVersion:1,tabs:[],items:[{...item,...extra}],
  }));
  const legacy = parse({});
  expect(legacy.items[0].readingHistory).toBeUndefined();
  const event = {at,progress:'2'};
  const current = parse({rating:5,tags:['Livro'],readingHistory:[{...event,unexpected:'private'}]});
  const merged = reconcileBackupImport(current,legacy,'merge');
  expect(merged.items).toHaveLength(1);
  expect(merged.items[0]).toMatchObject({status,rating:5,tags:['Livro']});
  expect(merged.items[0].readingHistory).toEqual([event]);
});
