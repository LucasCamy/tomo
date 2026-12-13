import { getMetaValue, OWNER_KEY, PAIR_KEY, syncLocal } from '../lib/db';
import { validateReplica, type Replica } from './replica';

export type Pair = { secret: string; until: number; last?: number };
export const site = 'https://tomo.cloudlane.com.br';
export const pairPattern = /^([a-p]{32})\.([a-f0-9-]{36})$/;

// Capas incorporadas podem ultrapassar o limite de uma mensagem do Chrome.
function send(port: chrome.runtime.Port, value: object) {
  const text = JSON.stringify(value);
  for (let i = 0; i < text.length; i += 512000) port.postMessage(text.slice(i, i + 512000));
  port.postMessage(null);
}

function receive(port: chrome.runtime.Port, done: (value: unknown) => void) {
  let text = '';
  let complete = false;
  const listener = (part: unknown) => {
    if (complete) return;
    if (part === null) {
      complete = true;
      try { done(JSON.parse(text)); } catch { port.disconnect(); }
    } else if (typeof part === 'string') text += part;
    else port.disconnect();
  };
  port.onMessage.addListener(listener);
}

export function listenForWeb() {
  chrome.runtime.onConnectExternal.addListener(port => {
    if (port.name !== 'tomo-sync-1' || port.sender?.origin !== site || port.sender.frameId !== 0 ||
        !port.sender.url?.startsWith(site + '/')) {
      port.disconnect();
      return;
    }
    receive(port, async raw => {
      try {
        const { owner, secret, doc } = raw as { owner: string; secret: string; doc: unknown };
        const pair = await getMetaValue<Pair>(PAIR_KEY);
        if (!pair || pair.secret !== secret || pair.until < Date.now()) throw new Error('Código inválido ou vínculo desativado.');
        if (typeof owner !== 'string' || !owner) throw new Error('Conta não identificada.');
        const bound = await getMetaValue<string>(OWNER_KEY);
        if (bound && bound !== owner) throw new Error('A extensão já está vinculada a outra conta.');
        const result = await syncLocal(owner, [validateReplica(doc)], secret);
        send(port, { doc: result.doc });
      } catch (error) {
        try { send(port, { error: error instanceof Error ? error.message : 'Falha na extensão.' }); } catch { /* fechada */ }
      }
    });
  });
}

export function exchange(code: string, owner: string, doc: Replica): Promise<Replica> {
  return new Promise((resolve, reject) => {
    const match = pairPattern.exec(code);
    if (!match || typeof chrome === 'undefined' || !chrome.runtime?.connect) {
      throw new Error('Use o código no mesmo perfil do Chrome em que instalou a extensão.');
    }
    const port = chrome.runtime.connect(match[1], { name: 'tomo-sync-1' });
    const timer = setTimeout(() => { port.disconnect(); reject(new Error('A extensão não respondeu.')); }, 45000);
    port.onDisconnect.addListener(() => {
      clearTimeout(timer);
      void chrome.runtime.lastError;
      reject(new Error('Abra o Tomo no mesmo perfil da extensão e confira o código.'));
    });
    receive(port, raw => {
      clearTimeout(timer);
      const response = raw as { error?: string; doc?: Replica };
      try {
        if (response.error) throw new Error(response.error);
        resolve(validateReplica(response.doc));
      } catch (e) { reject(e); }
      finally { port.disconnect(); }
    });
    send(port, { owner, secret: match[2], doc });
  });
}
