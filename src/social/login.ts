import { stopPush } from './pushDevice';
import { stableId, legacyId, storeId } from '../lib/extensionIds';

import { endpoint, forget, onRemoved, renew, requestSession, restoreSession, SessionEnded, startSession, type Session } from './session';

const site = 'https://tomo.cloudlane.com.br';

const supportedIds = [stableId, legacyId, storeId];
const entryError = 'Entrada não concluída. Confira se o Google verificou seu e-mail e tente novamente mais tarde.';

export function supportsSocialLogin(extension: boolean) {
  return !extension || (typeof chrome !== 'undefined' && supportedIds.includes(chrome.runtime?.id));
}

function encode(bytes: Uint8Array) {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export async function challenge(verifier: string) {
  return encode(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
}

export function readCode(raw: string, expected: string) {
  const url = new URL(raw);
  if (url.origin + url.pathname !== expected || url.username || url.password) throw new Error('Retorno inválido.');
  const code = url.searchParams.get('code');
  if (!code || url.searchParams.has('error') || !/^[\w-]{16,256}$/.test(code)) {
    throw new Error(entryError);
  }
  return code;
}

async function getCode(verifier: string, extension: boolean) {
  const target = extension ? chrome.runtime.id : 'web';
  if (!supportsSocialLogin(extension)) throw new Error('Abra a área Social em tomo.cloudlane.com.br.');
  if (!extension && location.origin !== site) throw new Error('O login está disponível em tomo.cloudlane.com.br.');
  const start = endpoint + 'start?target=' + target + '&challenge=';
  if (extension) {
    const url = start + await challenge(verifier);
    const result = await chrome.identity.launchWebAuthFlow({ interactive: true, url }).catch(() => undefined);
    if (!result) throw new Error('A janela de login foi fechada ou o Google está indisponível.');
    return readCode(result, chrome.identity.getRedirectURL('social'));
  }
  // Abrir durante o clique mantém a estante e a autorização do Drive na aba atual.
  const popup = window.open('about:blank', '_blank', 'popup,width=510,height=680');
  if (!popup) throw new Error('Permita a janela de login do Tomo e tente novamente.');
  try {
    const url = start + await challenge(verifier);
    return await new Promise<string>((resolve, reject) => {
      const finish = (code?: string) => {
        clearInterval(timer);
        window.removeEventListener('message', receive);
        if (code) resolve(code);
        else reject(new Error(entryError));
      };
      const receive = (event: MessageEvent) => {
        if (event.origin !== site || event.source !== popup || event.data?.type !== 'tomo-social') return;
        const code = event.data.code;
        finish(typeof code === 'string' && /^[\w-]{16,256}$/.test(code) ? code : undefined);
      };
      const deadline = Date.now() + 300_000;
      const timer = setInterval(() => {
        if (popup.closed || Date.now() > deadline) finish();
      }, 750);
      window.addEventListener('message', receive);
      try { popup.location.replace(url); } catch { finish(); }
    });
  } finally { popup.close(); }
}

export async function exchange(code: string, verifier: string) {
  return requestSession('token', { auth_code: code, code_verifier: verifier });
}

type Status = { account?: string; sessionId?: string; busy?: boolean; email?: string; error?: string; deleted?: boolean; remembered?: boolean };
let state: Status = {};
let active: Session | undefined;
let expiration: number | undefined;
let pending: Promise<void> | undefined;
const listeners = new Set<() => void>();
function update(next: Status) {
  state = next;
  listeners.forEach(listener => listener());
}
export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export const snapshot = () => state;

const limits = new Map([
  ['discussion_limit', 'Limite de comentários ou reações atingido. Tente novamente após 00h UTC.'],
  ['discussion_unavailable', 'Conversa indisponível. Atualize a estante e confira seu acesso.'],
  ['report_limit', 'Cada conta pode enviar até 5 denúncias em 24 horas. Tente novamente mais tarde.'],
  ['friend_limit', 'O limite é de 200 amigos por conta. Uma das contas atingiu esse limite.'],
  ['request_limit', 'Você atingiu o limite de 30 pedidos de amizade por dia. Tente novamente após 00h UTC.'],
  ['shelf_limit', 'Você pode manter até 20 coleções publicadas. Atualize uma coleção existente ou remova uma publicação.'],
  ['reader_limit', 'Cada coleção aceita até 50 leitores, incluindo convites pendentes. Revise os destinatários.'],
  ['invite_limit', 'O limite é de 100 convites de leitura por dia. Reduza a lista ou tente novamente após 00h UTC.'],
]);

function clearSession(next: Status) {
  clearTimeout(expiration);
  active = undefined;
  pending = undefined;
  update(next);
}

async function endSession(next: Status) {
  const session = active;
  clearSession({ busy: true });
  try {
    if (session) await forget(session);
    update(next);
  } catch {
    update({ error: 'Não foi possível limpar a sessão salva. Verifique o armazenamento deste navegador.' });
  }
}

onRemoved(id => {
  if (active?.remembered && active.id === id) clearSession({});
});

function schedule(session: Session, retry = false) {
  clearTimeout(expiration);
  const lead = session.refresh ? Math.min(60_000, Math.max(1000, (session.expires - Date.now()) / 5)) : 0;
  const delay = retry ? 30_000 : Math.max(1000, session.expires - Date.now() - lead);
  expiration = window.setTimeout(() => {
    if (active?.id !== session.id) return;
    if (Date.now() >= session.until || !session.refresh) {
      void endSession({ error: 'Sessão encerrada. Entre novamente para usar o Social.' });
    } else void refreshAccess(session).catch(() => {});
  }, Math.min(delay, Math.max(0, session.until - Date.now())));
}

function connect(session: Session) {
  active = session;
  schedule(session);
  update({ account: session.account, sessionId: session.id, email: session.email, remembered: session.remembered });
}

// Não altera o snapshot na renovação. As consultas e os formulários pertencem à mesma sessão.
async function refreshAccess(session: Session) {
  if (active?.id !== session.id) throw new SessionEnded();
  if (pending) return pending;
  if (active !== session) return;
  pending = renew(session).then(next => {
    if (active !== session) throw new SessionEnded();
    active = next;
    schedule(next);
  }).catch(async error => {
    if (active === session) {
      if (error instanceof SessionEnded) await endSession({ error: error.message });
      else schedule(session, true);
    }
    throw error;
  }).finally(() => { if (active?.id === session.id) pending = undefined; });
  return pending;
}

let retryRestore = false;
export async function resumeSocial() {
  if (active || state.busy || !navigator.locks || !supportsSocialLogin(inExtension())) return;
  retryRestore = false;
  update({ busy: true });
  try {
    const saved = await restoreSession();
    if (saved) connect(saved);
    else update({});
  } catch (error) {
    retryRestore = !(error instanceof SessionEnded);
    update({ error: retryRestore ? 'Sessão social indisponível. Confira sua conexão e tente novamente.' : 'Entre novamente no Social.' });
  }
}

if (typeof window !== 'undefined' && window.addEventListener && (inExtension() || location.origin === site)) {
  const resume = () => {
    if (active && !state.busy && Date.now() >= active.expires - 30_000) void refreshAccess(active).catch(() => {});
    else if (retryRestore) void resumeSocial();
  };
  window.addEventListener('online', resume);
  window.addEventListener('focus', resume);
  void resumeSocial();
}

type SocialOperation =
  | 'social_delete' | 'social_state' | 'social_action' | 'social_profile' | 'social_report'
  | 'shelf_pins' | 'shelf_team' | 'shelf_change' | 'shelf_editor'
  | 'shelf_publish' | 'shelf_remove' | 'shelf_action' | 'shelf_list'
  | 'discussion_list' | 'discussion_action' | 'social_notifications' | 'social_mark_read'
  | 'social_push_settings' | 'social_push_save' | 'social_push_remove'
  | 'social_interactions' | 'social_set_interaction'
  | 'social_feed' | 'social_explore' | 'profile_view' | 'profile_showcase' | 'shelf_visibility' | 'shelf_create' | 'shelf_update'
  | 'admin_dashboard' | 'admin_action';

export async function socialRequest(operation: SocialOperation, body: object): Promise<unknown> {
  if (!active) throw new Error('Entre no Tomo Social.');
  const id = active.id;
  if (Date.now() >= active.until || Date.now() >= active.expires - 5000) await refreshAccess(active);
  if (active?.id !== id) throw new SessionEnded();
  return send(operation, body, active, true);
}

async function send(operation: SocialOperation, body: object, session: Session, retry: boolean): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(site + '/social/v1/' + operation, {
      method:'POST', credentials:'omit', cache:'no-store', redirect:'error',
      headers: { Authorization: 'Bearer ' + session.token, 'Content-Type':'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(10000)
    });
  } catch {
    throw new Error('Sem confirmação do servidor. Atualize a aba Social antes de tentar novamente.');
  }
  if (active?.id !== session.id) throw new Error('Sessão encerrada.');
  if (res.status === 401 && retry && session.refresh) {
    await refreshAccess(session);
    if (active?.id !== session.id) throw new SessionEnded();
    return send(operation, body, active, false);
  }
  if (res.status === 401 || res.status === 403) {
    const error = 'Sessão social encerrada ou acesso indisponível. Entre novamente.';
    await endSession({ error });
    throw new Error(error);
  }
  if (res.status === 429) throw new Error('Muitas tentativas. Aguarde um pouco antes de tentar novamente.');
  if (!res.ok) {
    const failure = await res.json().catch(() => null);
    const limit = failure?.code === 'P0001' && limits.get(failure.message);
    throw new Error(limit || 'O servidor não confirmou a operação. Atualize a aba Social.');
  }
  const data: unknown = await res.json();
  if (active?.id !== session.id) throw new Error('Sessão encerrada.');
  return data;
}

export async function deleteSocialAccount(confirmation: string) {
  if (confirmation !== 'EXCLUIR') throw new Error('Digite EXCLUIR para confirmar.');
  const id = active?.id;
  const deleted = await socialRequest('social_delete', { confirmation });
  if (active?.id !== id || deleted !== true) throw new Error('O servidor não confirmou a exclusão.');
  await endSession({ deleted: true });
  // A exclusão já removeu o registro no servidor.
  await stopPush(inExtension(), async () => true).catch(() => {});
}

export async function signIn(extension: boolean, remember = true) {
  if (state.busy || active) return;
  retryRestore = false;
  if (!navigator.onLine) return update({ error: 'Conecte-se à internet para entrar. Sua estante funciona offline.' });
  update({ busy: true });
  try {
    const verifier = encode(crypto.getRandomValues(new Uint8Array(48)));
    const session = await exchange(await getCode(verifier, extension), verifier);
    connect(await startSession(session, remember));
  } catch (error) {
    update({ error: error instanceof Error && !(error instanceof TypeError) && !(error instanceof DOMException)
      ? error.message : 'Não foi possível conectar ao Tomo. Tente novamente.' });
  }
}

function inExtension() {
  return typeof location !== 'undefined' && location.protocol === 'chrome-extension:';
}

export async function signOut() {
  if (!active || state.busy) return;
  const current = active;
  clearTimeout(expiration);
  update({ busy:true });
  const warning = await stopPush(inExtension(), async endpoint =>
    await socialRequest('social_push_remove', { endpoint }) === true
  ).then(() => '', () => 'Saída concluída. Confira a permissão de avisos neste dispositivo.');
  const authorization = 'Bearer ' + (active ?? current).token;
  await endSession({ busy: true });
  if (state.error) return;
  try {
    const res = await fetch(endpoint + 'logout', {
      method: 'POST', credentials: 'omit', redirect: 'error', cache: 'no-store',
      headers: { Authorization: authorization }, signal: AbortSignal.timeout(8000)
    });
    if (!res.ok && res.status !== 401) throw new Error();
    update(warning ? {error:warning} : {});
  } catch {
    update({ error: 'Sessão removida deste navegador. O servidor não confirmou a saída.' });
  }
}
