import { afterEach, expect, test, vi } from 'vitest';
import { challenge, exchange, readCode, signIn, signOut, snapshot } from '../../social/login';

afterEach(() => { vi.unstubAllGlobals(); });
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
    access_token:'social',provider_token:'discard',refresh_token:'discard',expires_in:7200
  }));
  vi.stubGlobal('fetch',fetch);
  expect(await exchange('code','verifier')).toEqual({token:'social',email:'a@example.org',duration:3600000});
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
