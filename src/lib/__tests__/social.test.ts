import { getDashboard, moderate, reportProfile } from '../../social/adminApi';
import { getSocialState } from '../../social/socialApi';
import { afterEach, expect, test, vi } from 'vitest';
import {
  challenge, deleteSocialAccount, exchange, readCode, signIn, signOut,
  snapshot, socialRequest, supportsSocialLogin,
} from '../../social/login';

afterEach(() => { vi.unstubAllGlobals(); });

test('orienta instalações antigas a usar a web sem iniciar OAuth com outro ID', async () => {
  const launchWebAuthFlow = vi.fn();
  vi.stubGlobal('chrome', { runtime: { id: 'antigo' }, identity: { launchWebAuthFlow } });
  vi.stubGlobal('navigator', { onLine: true });
  expect(supportsSocialLogin(false)).toBe(true);
  expect(supportsSocialLogin(true)).toBe(false);
  await signIn(true);
  expect(snapshot().error).toContain('tomo.cloudlane.com.br');
  expect(launchWebAuthFlow).not.toHaveBeenCalled();
});

async function mockSession(id = 'dimiioaaioepjhilifencdkphicimkah') {
  const getRedirectURL = () => 'https://' + id + '.chromiumapp.org/social';
  const getAuthToken = vi.fn();
  vi.stubGlobal('chrome', { runtime: { id }, identity: {
    getAuthToken, getRedirectURL, launchWebAuthFlow: async () => getRedirectURL() + '?code=' + 'a'.repeat(36),
  } });
  vi.stubGlobal('navigator', { onLine: true });
  vi.stubGlobal('window', { setTimeout });
  const fetch = vi.fn().mockResolvedValueOnce(Response.json({
    user: { app_metadata: { provider: 'google' }, email: 'a@example.org', email_confirmed_at: 'today' },
    access_token: 'session', expires_in: 3600,
  }));
  vi.stubGlobal('fetch', fetch);
  await signIn(true);
  expect(snapshot().email).toBe('a@example.org');
  return { fetch, getAuthToken };
}

test('exclusão exige palavra exata e confirmação do servidor, sem usar o Drive', async () => {
  const { fetch, getAuthToken } = await mockSession();
  await expect(deleteSocialAccount('excluir')).rejects.toThrow('EXCLUIR');
  expect(fetch).toHaveBeenCalledTimes(1);
  fetch.mockResolvedValueOnce(Response.json(false));
  await expect(deleteSocialAccount('EXCLUIR')).rejects.toThrow('não confirmou');
  expect(snapshot().email).toBe('a@example.org');
  fetch.mockResolvedValueOnce(Response.json(true));
  await deleteSocialAccount('EXCLUIR');
  expect(fetch).toHaveBeenLastCalledWith('https://tomo.cloudlane.com.br/social/v1/social_delete', expect.objectContaining({
    method: 'POST', credentials: 'omit', body: JSON.stringify({ confirmation: 'EXCLUIR' }),
  }));
  expect(snapshot()).toEqual({ deleted: true });
  await expect(socialRequest('social_state', {})).rejects.toThrow('Entre');
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(getAuthToken).not.toHaveBeenCalled();
});

test('traduz os limites sem revelar erros internos e encerra a sessão revogada', async () => {
  const { fetch } = await mockSession();
  for (const [message, expected] of [
    ['request_limit', '30 pedidos'], ['friend_limit', '200 amigos'], ['shelf_limit', '20 coleções'],
    ['reader_limit', '50 leitores'], ['invite_limit', '100 convites'], ['interno', 'não confirmou'],
  ]) {
    fetch.mockResolvedValueOnce(Response.json({ code: 'P0001', message }, { status: 400 }));
    await expect(socialRequest('social_action', {})).rejects.toThrow(expected);
  }
  fetch.mockResolvedValueOnce(new Response(null, { status: 429 }));
  await expect(socialRequest('social_action', {})).rejects.toThrow('Muitas tentativas');
  expect(snapshot().email).toBe('a@example.org');
  fetch.mockResolvedValueOnce(new Response(null, { status: 403 }));
  await expect(socialRequest('social_state', {})).rejects.toThrow('encerrada');
  expect(snapshot().email).toBeUndefined();
});
test('PKCE S256 segue o vetor da RFC 7636', async () => {
  expect(await challenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'))
    .toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
});
test('recusa erros e retornos fora da origem e caminho exatos', () => {
  const dest = 'https://example.org/social';
  const code = 'a'.repeat(36);
  expect(readCode(dest+'?code='+code,dest)).toBe(code);
  for (const url of ['https://example.org.invalid/social','https://example.org/other',dest+'?error=denied&']) {
    expect(() => readCode(url+'?code='+code,dest)).toThrow();
  }
  expect(() => readCode(dest+'#access_token=abc',dest)).toThrow();
});
test('retém só a sessão privada e não usa o Drive', async () => {
  const fetch = vi.fn().mockResolvedValue(Response.json({
    user:{app_metadata:{provider:'google'}, email:'a@example.org',email_confirmed_at:'today'},
    access_token:'social',provider_token:'discard',refresh_token:'rotation',expires_in:7200
  }));
  vi.stubGlobal('fetch',fetch);
  expect(await exchange('code','verifier')).toEqual({token:'social',refresh:'rotation',email:'a@example.org',duration:3600000});
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledWith('https://tomo.cloudlane.com.br/auth/v1/token',expect.objectContaining({
    credentials:'omit',cache:'no-store',redirect:'error',body:JSON.stringify({auth_code:'code',code_verifier:'verifier'})
  }));
});
test('não aceita sessão sem e-mail confirmado', async () => {
  vi.stubGlobal('fetch',async () => Response.json({user:{app_metadata:{provider:'google'}}}));
  await expect(exchange('code','verifier')).rejects.toThrow('Sessão inválida');
});
test.each(['dimiioaaioepjhilifencdkphicimkah','dbeeajlbgjoljicnnoekfbjoofiagfco'])(
  'entrada e saída na extensão %s não chamam o Drive', async id => {
    const getAuthToken = vi.fn();
    const getRedirectURL = () => 'https://' + id + '.chromiumapp.org/social';
    const launchWebAuthFlow = vi.fn(async () => getRedirectURL()+'?code='+'a'.repeat(36));
    vi.stubGlobal('chrome',{runtime:{id},identity:{getAuthToken,getRedirectURL,launchWebAuthFlow}});
    vi.stubGlobal('navigator',{onLine:true});
    vi.stubGlobal('window',{setTimeout});
    const fetch = vi.fn().mockResolvedValueOnce(Response.json({
      user:{app_metadata:{provider:'google'},email:'a@example.org',email_confirmed_at:'today'},
      access_token:'session',expires_in:3600
    })).mockResolvedValueOnce(new Response(null,{status:204}));
    vi.stubGlobal('fetch',fetch);
    await signIn(true);
    expect(snapshot().email).toBe('a@example.org');
    const {code_verifier} = JSON.parse(fetch.mock.calls[0][1].body);
    expect(launchWebAuthFlow).toHaveBeenCalledWith({interactive:true,
      url:'https://tomo.cloudlane.com.br/auth/v1/start?target='+id+'&challenge='+await challenge(code_verifier)});
    await signOut();
    expect(snapshot()).toEqual({});
    expect(fetch.mock.calls[1][0]).toBe('https://tomo.cloudlane.com.br/auth/v1/logout');
    expect(getAuthToken).not.toHaveBeenCalled();
  });

test.each(['dimiioaaioepjhilifencdkphicimkah', 'dbeeajlbgjoljicnnoekfbjoofiagfco'])(
  'usa a sessão social para moderação e denúncias na extensão %s', async id => {
    const { fetch, getAuthToken } = await mockSession(id);
    const state = {admin:true, profile:null, friends:[], incoming:[], outgoing:[], blocked:[]};
    const dashboard = {stats:{users:2}, total:2, users:[], reports:[], audit:[]};
    fetch.mockResolvedValueOnce(Response.json(state))
      .mockResolvedValueOnce(Response.json(dashboard))
      .mockResolvedValueOnce(Response.json(true))
      .mockResolvedValueOnce(Response.json(true))
      .mockResolvedValueOnce(Response.json({...state, admin:false}))
      .mockResolvedValueOnce(new Response(null, {status:403}));
    expect((await getSocialState()).admin).toBe(true);
    expect(await getDashboard('',1)).toEqual(dashboard);
    await moderate('resolve','report-id');
    await reportProfile('exemplo','spam');
    expect((await getSocialState()).admin).toBe(false);
    await expect(getDashboard('',1)).rejects.toThrow('encerrada');
    expect(snapshot().email).toBeUndefined();
    const calls = fetch.mock.calls.slice(1);
    expect(calls.map(([url]) => url.split('/').pop())).toEqual([
      'social_state','admin_dashboard','admin_action','social_report','social_state','admin_dashboard',
    ]);
    for (const [,request] of calls) {
      expect(request.headers.Authorization).toBe('Bearer session');
      expect(request.cache).toBe('no-store');
    }
    expect(getAuthToken).not.toHaveBeenCalled();
  }
);
