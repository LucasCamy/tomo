import { afterEach, describe, expect, it, vi } from 'vitest';
import { handlePushCommand, pushDevice, stopPush } from './pushDevice';
import { loadSettings, parseSettings, saveSettings } from './pushApi';
import { socialRequest } from './login';
import workerScript from '../../scripts/web-worker.js?raw';

vi.mock('./login', () => ({socialRequest:vi.fn(), snapshot:() => 'test'}));
const request = vi.mocked(socialRequest);
const publicKey = btoa(String.fromCharCode(4) + 'A'.repeat(64)).replace(/=+$/, '');
const settings = {publicKey, subscribed:false, kinds:['update' as const], intervalMinutes:15};
const device = {endpoint:'https://example.org/push', auth:'test', p256dh:'test'};
const subscribe = vi.fn();
const unsubscribe = vi.fn();
function browser() {
  const requestPermission = vi.fn().mockResolvedValue('granted');
  const sub = {endpoint:device.endpoint, toJSON:() => ({keys:device}), unsubscribe};
  const manager = {getSubscription:async () => sub, subscribe} as unknown as PushManager;
  vi.stubGlobal('window', {Notification:{requestPermission}, PushManager:{}});
  vi.stubGlobal('Notification', {requestPermission});
  vi.stubGlobal('navigator',{serviceWorker:{getRegistration:async () => ({active:true,pushManager:manager})}});
  subscribe.mockResolvedValue(sub);
  unsubscribe.mockResolvedValue(true);
  return {requestPermission,manager};
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe('Avisos por dispositivo', () => {
  it('só lê as configurações ao abrir e pede permissão ao ativar', async () => {
    const {requestPermission} = browser();
    request.mockResolvedValueOnce(settings).mockResolvedValueOnce(true);
    expect(await loadSettings(false)).toEqual({settings,hasDevice:true});
    expect(requestPermission).not.toHaveBeenCalled();
    expect(request).toHaveBeenCalledWith('social_push_settings', {endpoint:device.endpoint});
    await saveSettings(false,settings,true);
    expect(requestPermission).toHaveBeenCalledOnce();
    expect(subscribe).toHaveBeenCalledWith({userVisibleOnly:true, applicationServerKey:expect.any(Uint8Array)});
    expect(request).toHaveBeenCalledWith('social_push_save', {...device, kinds:['update'], interval_minutes:15});
  });

  it('recusa tipos, frequência e chave de servidor inválidos', () => {
    for (const invalid of [{kinds:[]},{kinds:['update','update']},{kinds:['outro']},{intervalMinutes:2},
      {publicKey:'fake'},{publicKey:'A'.repeat(87)},{subscribed:1}]) {
      expect(() => parseSettings({...settings,...invalid})).toThrow();
    }
  });

  it('mantém a permissão do Chrome opcional e não consulta o worker sem permissão', async () => {
    const permissions = {contains:vi.fn().mockResolvedValue(false),request:vi.fn().mockResolvedValue(false)};
    const sendMessage = vi.fn();
    vi.stubGlobal('chrome',{permissions,runtime:{sendMessage}});
    expect(await pushDevice(true,{action:'read'})).toBeNull();
    expect(permissions.request).not.toHaveBeenCalled();
    await expect(saveSettings(true,settings,false)).rejects.toThrow('não autorizados');
    expect(permissions.request).toHaveBeenCalledWith({permissions:['notifications']});
    expect(sendMessage).not.toHaveBeenCalled();
    expect(request).not.toHaveBeenCalled();
  });

  it('reverte uma inscrição nova recusada pelo servidor, preservando uma anterior', async () => {
    browser();
    request.mockResolvedValue(false);
    await expect(saveSettings(false,settings,true)).rejects.toThrow();
    expect(unsubscribe).not.toHaveBeenCalled();
    await expect(saveSettings(false,settings,false)).rejects.toThrow();
    expect(unsubscribe).toHaveBeenCalledOnce();
  });

  it('protege outra inscrição e tenta desativar a local mesmo sem resposta remota', async () => {
    const {manager} = browser();
    await expect(handlePushCommand(manager,{action:'remove',endpoint:'outro'})).rejects.toThrow();
    expect(unsubscribe).not.toHaveBeenCalled();
    const remove = vi.fn().mockRejectedValue(new Error());
    await expect(stopPush(false, remove)).rejects.toThrow('navegador');
    expect(remove).toHaveBeenCalledWith(device.endpoint);
    expect(unsubscribe).toHaveBeenCalledOnce();
  });
});

it('worker web ignora payload, foca a estante existente ou abre o destino fixo offline', async () => {
  const handlers = new Map<string, (event:object) => void>();
  const showNotification = vi.fn().mockResolvedValue(undefined);
  const app = {url:'https://example.org/', postMessage:vi.fn(), focus:vi.fn()};
  const clients = {matchAll:vi.fn().mockResolvedValueOnce([app]).mockResolvedValueOnce([]),openWindow:vi.fn()};
  const self = {
    registration:{showNotification}, clients, location:{origin:'https://example.org'},
    addEventListener:(key:string,fn:(event:object)=>void) => handlers.set(key,fn),
  };
  new Function('self','version','integrity',workerScript)(self,'test',{});
  const waitUntil = vi.fn();
  handlers.get('push')!({waitUntil,data:{url:'https://untrusted.example',handle:'@secret'}});
  await waitUntil.mock.calls[0][0];
  expect(showNotification).toHaveBeenCalledWith('Tomo Social',expect.objectContaining({tag:'tomo-social'}));
  expect(JSON.stringify(showNotification.mock.calls)).not.toMatch(/secret|untrusted/);
  const notification = {tag:'tomo-social', close:vi.fn()};
  handlers.get('notificationclick')!({waitUntil,notification});
  await waitUntil.mock.calls[1][0];
  expect(app.postMessage).toHaveBeenCalledWith({type:'tomo-open-social'});
  expect(app.focus).toHaveBeenCalledOnce();
  handlers.get('notificationclick')!({waitUntil,notification});
  await waitUntil.mock.calls[2][0];
  expect(clients.openWindow).toHaveBeenCalledWith('/#social');
});
