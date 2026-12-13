const site = 'https://tomo.cloudlane.com.br';
const endpoint = site + '/auth/v1/';
const supportedIds = ['dimiioaaioepjhilifencdkphicimkah', 'dbeeajlbgjoljicnnoekfbjoofiagfco'];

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
    throw new Error('Entrada não concluída. Use a conta convidada e tente novamente.');
  }
  return code;
}

async function getCode(verifier: string, extension: boolean) {
  const target = extension ? chrome.runtime.id : 'web';
  if (extension && !supportedIds.includes(target)) throw new Error('Use uma instalação compatível do Tomo.');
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
        else reject(new Error('Entrada não concluída. Use a conta convidada e tente novamente.'));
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
  if (!res.ok) throw new Error('Não foi possível confirmar a entrada. Confira o convite e tente novamente.');
  const { user, access_token, expires_in } = await res.json();
  if (user?.app_metadata?.provider !== 'google' || !user.email_confirmed_at ||
      typeof user.email !== 'string' || !user.email || typeof access_token !== 'string' ||
      !access_token || !Number.isFinite(expires_in) || expires_in <= 0) throw new Error('Sessão inválida.');
  return { email: user.email as string, token: access_token, duration: Math.min(expires_in, 3600) * 1000 };
}

type Status = { busy?: boolean; email?: string; error?: string };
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

export async function socialRequest(operation: 'social_state' | 'social_action' | 'social_profile' | 'shelf_publish' | 'shelf_remove' | 'shelf_action' | 'shelf_list', body: object): Promise<unknown> {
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
  if (res.status === 401 || res.status === 403 || token !== active) throw new Error('Sessão inválida. Entre novamente.');
  if (!res.ok) throw new Error('O servidor não confirmou a operação. Atualize a aba Social.');
  const data: unknown = await res.json();
  if (token !== active) throw new Error('Sessão encerrada.');
  return data;
}

export async function signIn(extension: boolean) {
  if (state.busy || token) return;
  if (!navigator.onLine) return update({ error: 'Conecte-se à internet para entrar. Sua estante funciona offline.' });
  update({ busy: true });
  try {
    const verifier = encode(crypto.getRandomValues(new Uint8Array(48)));
    const session = await exchange(await getCode(verifier, extension), verifier);
    token = session.token;
    expiration = window.setTimeout(() => {
      token = '';
      update({ error: 'Sessão encerrada. Entre novamente para usar o social.' });
    }, session.duration);
    update({ email: session.email });
  } catch (error) {
    update({ error: error instanceof Error && !(error instanceof TypeError) && !(error instanceof DOMException)
      ? error.message : 'Não foi possível conectar ao Tomo. Tente novamente.' });
  }
}

export async function signOut() {
  if (!token) return;
  const authorization = 'Bearer ' + token;
  token = '';
  clearTimeout(expiration);
  update({ busy: true });
  try {
    const res = await fetch(endpoint + 'logout', {
      method: 'POST', credentials: 'omit', redirect: 'error', cache: 'no-store',
      headers: { Authorization: authorization }, signal: AbortSignal.timeout(8000)
    });
    if (!res.ok && res.status !== 401) throw new Error();
    update({});
  } catch {
    update({ error: 'Você saiu nesta aba. O servidor não confirmou a saída. A sessão expira em até uma hora.' });
  }
}
