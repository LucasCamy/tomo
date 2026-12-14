// A inscrição pertence ao navegador. Não trafega o token social no service worker.
type PushCommand = { action:'read' } | { action:'subscribe'; key:string } | { action:'remove'; endpoint:string };
type Device = { endpoint: string; p256dh: string; auth: string };
const unavailable = 'Avisos indisponíveis. Atualize o Tomo ou instale a versão web na tela inicial.';
const denied = 'Avisos não autorizados. Confira a permissão de notificações no navegador.';
const permission: chrome.permissions.Permissions = { permissions: ['notifications'] };

export function vapidKey(input: string) {
  if (!/^[A-Za-z0-9_-]{87}=?$/.test(input)) throw new Error(unavailable);
  const bytes = Uint8Array.from(atob(input.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  if (bytes.length !== 65 || bytes[0] !== 4) throw new Error(unavailable);
  return bytes;
}

export async function handlePushCommand(manager: PushManager, command: PushCommand): Promise<Device | null> {
  const sub = command.action === 'subscribe'
    ? await manager.subscribe({ userVisibleOnly: true, applicationServerKey: vapidKey(command.key) })
    : await manager.getSubscription();
  if (!sub) return null;
  if (command.action === 'remove') {
    if (sub.endpoint !== command.endpoint || !await sub.unsubscribe()) throw new Error(unavailable);
    return null;
  }
  const keys = sub.toJSON().keys;
  if (!sub.endpoint.startsWith('https://') || !keys?.p256dh || !keys.auth) throw new Error(unavailable);
  return { endpoint:sub.endpoint, p256dh:keys.p256dh, auth:keys.auth };
}

export async function pushDevice(extension: boolean, command: PushCommand): Promise<Device | null> {
  try {
    if (extension) {
      if (command.action === 'subscribe') {
        if (!await chrome.permissions.request(permission)) throw new Error(denied);
      } else if (!await chrome.permissions.contains(permission)) return null;
      const result = await chrome.runtime.sendMessage({ type:'tomo-push', command });
      if (!result?.ok) throw new Error(unavailable);
      return result.device;
    }
    if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
      if (command.action === 'read') return null;
      throw new Error(unavailable);
    }
    if (command.action === 'subscribe' && await Notification.requestPermission() !== 'granted') {
      throw new Error(denied);
    }
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg?.active) throw new Error(unavailable);
    return await handlePushCommand(reg.pushManager, command);
  } catch (err) {
    throw new Error(err instanceof Error && (err.message === denied || err.name === 'NotAllowedError') ? denied : unavailable);
  }
}

export async function stopPush(extension: boolean, remove: (endpoint: string) => Promise<boolean>) {
  const device = await pushDevice(extension, {action:'read'});
  if (!device) return;
  const { endpoint } = device;
  const [server, browser] = await Promise.allSettled([
    remove(endpoint), pushDevice(extension, {action:'remove', endpoint}),
  ]);
  if (browser.status === 'rejected') throw new Error('Confira a permissão de notificações no navegador.');
  if (server.status !== 'fulfilled' || !server.value) {
    throw new Error('Avisos desativados neste navegador. O servidor não confirmou a remoção.');
  }
}
