import { stopPush } from './pushDevice';
import { stableId, legacyId } from '../lib/extensionIds';

const site = 'https://tomo.cloudlane.com.br';
const endpoint = site + '/auth/v1/';
const supportedIds = [stableId, legacyId];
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
  const res = await fetch(endpoint + 'token', {
    method: 'POST', credentials: 'omit', redirect: 'error', cache: 'no-store',
    headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15000),
    body: JSON.stringify({ auth_code: code, code_verifier: verifier })
  });
  if (!res.ok) throw new Error(entryError);
  const { user, access_token, expires_in } = await res.json();
  if (user?.app_metadata?.provider !== 'google' || !user.email_confirmed_at ||
      typeof user.email !== 'string' || !user.email || typeof access_token !== 'string' ||
      !access_token || !Number.isFinite(expires_in) || expires_in <= 0) throw new Error('Sessão inválida.');
  return { email: user.email as string, token: access_token, duration: Math.min(expires_in, 3600) * 1000 };
}

type Status = { busy?: boolean; email?: string; error?: string; deleted?: boolean };
let state: Status = {};
let token = '';
let expiration: number | undefined;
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

function endSession(next: Status) {
  clearTimeout(expiration);
  token = '';
  update(next);
}

type SocialOperation =
  | 'social_delete' | 'social_state' | 'social_action' | 'social_profile' | 'social_report'
  | 'shelf_team' | 'shelf_change' | 'shelf_editor'
  | 'shelf_publish' | 'shelf_remove' | 'shelf_action' | 'shelf_list'
  | 'discussion_list' | 'discussion_action' | 'social_notifications' | 'social_mark_read'
  | 'social_push_settings' | 'social_push_save' | 'social_push_remove'
  | 'social_interactions' | 'social_set_interaction'
  | 'social_feed' | 'social_explore' | 'profile_view' | 'profile_showcase' | 'shelf_visibility' | 'shelf_create' | 'shelf_update'
  | 'admin_dashboard' | 'admin_action';

export async function socialRequest(operation: SocialOperation, body: object): Promise<unknown> {
  const active = token;
  if (!active) throw new Error('Entre no Tomo Social.');
  let res: Response;
  try {
    res = await fetch(site + '/social/v1/' + operation, {
      method:'POST', credentials:'omit', cache:'no-store', redirect:'error',
      headers: { Authorization: 'Bearer ' + active, 'Content-Type':'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(10000)
    });
  } catch {
    throw new Error('Sem confirmação do servidor. Atualize a aba Social antes de tentar novamente.');
  }
  if (token !== active) throw new Error('Sessão encerrada.');
  if (res.status === 401 || res.status === 403) {
    const error = 'Sessão social encerrada ou acesso indisponível. Entre novamente.';
    endSession({ error });
    throw new Error(error);
  }
  if (res.status === 429) throw new Error('Muitas tentativas. Aguarde um pouco antes de tentar novamente.');
  if (!res.ok) {
    const failure = await res.json().catch(() => null);
    const limit = failure?.code === 'P0001' && limits.get(failure.message);
    throw new Error(limit || 'O servidor não confirmou a operação. Atualize a aba Social.');
  }
  const data: unknown = await res.json();
  if (token !== active) throw new Error('Sessão encerrada.');
  return data;
}

export async function deleteSocialAccount(confirmation: string) {
  if (confirmation !== 'EXCLUIR') throw new Error('Digite EXCLUIR para confirmar.');
  const active = token;
  const deleted = await socialRequest('social_delete', { confirmation });
  if (token !== active || deleted !== true) throw new Error('O servidor não confirmou a exclusão.');
  endSession({ deleted: true });
  // A exclusão já removeu o registro no servidor.
  await stopPush(inExtension(), async () => true).catch(() => {});
}

export async function signIn(extension: boolean) {
  if (state.busy || token) return;
  if (!navigator.onLine) return update({ error: 'Conecte-se à internet para entrar. Sua estante funciona offline.' });
  update({ busy: true });
  try {
    const verifier = encode(crypto.getRandomValues(new Uint8Array(48)));
    const session = await exchange(await getCode(verifier, extension), verifier);
    token = session.token;
    expiration = window.setTimeout(() => endSession({ error: 'Sessão encerrada. Entre novamente para usar o social.' }), session.duration);
    update({ email: session.email });
  } catch (error) {
    update({ error: error instanceof Error && !(error instanceof TypeError) && !(error instanceof DOMException)
      ? error.message : 'Não foi possível conectar ao Tomo. Tente novamente.' });
  }
}

function inExtension() {
  return typeof location !== 'undefined' && location.protocol === 'chrome-extension:';
}

export async function signOut() {
  if (!token || state.busy) return;
  const authorization = 'Bearer ' + token;
  update({ busy:true });
  const warning = await stopPush(inExtension(), async endpoint =>
    await socialRequest('social_push_remove', { endpoint }) === true
  ).then(() => '', () => 'Saída concluída. Confira a permissão de avisos neste dispositivo.');
  endSession({ busy: true });
  try {
    const res = await fetch(endpoint + 'logout', {
      method: 'POST', credentials: 'omit', redirect: 'error', cache: 'no-store',
      headers: { Authorization: authorization }, signal: AbortSignal.timeout(8000)
    });
    if (!res.ok && res.status !== 401) throw new Error();
    update(warning ? {error:warning} : {});
  } catch {
    update({ error: 'Você saiu nesta aba. O servidor não confirmou a saída. A sessão expira em até uma hora.' });
  }
}
