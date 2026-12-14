import { renderToStaticMarkup } from 'react-dom/server';
import { Bell, CircleUserRound, Pencil, ShieldCheck } from 'lucide-react';
import { expect, it } from 'vitest';
import { AccountAction } from './AccountAction';

it.each([
  ['Meu perfil', CircleUserRound],
  ['Editar perfil', Pencil],
  ['Administração', ShieldCheck],
  ['Notificações', Bell],
] as const)('identifica o atalho %s pelo mouse e pelo leitor de tela', (label, icon) => {
  const html = renderToStaticMarkup(<AccountAction icon={icon} label={label} disabled/>);
  expect(html).toContain('aria-label="' + label + '"');
  expect(html).toContain('title="' + label + '"');
  expect(html).toContain('disabled=""');
  expect(html).not.toContain('>' + label + '<');
});

it('preserva a contagem exata no nome acessível quando o contador é abreviado', () => {
  const html = renderToStaticMarkup(<AccountAction icon={Bell} label="Notificações" unread={100}/>);
  expect(html).toContain('Notificações (100 não lidas)');
  expect(html).toContain('>99+</span>');
});
