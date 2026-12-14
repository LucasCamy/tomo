import { socialRequest, snapshot } from './login';
import { pushDevice, stopPush, vapidKey } from './pushDevice';
import type { NotificationItem } from './notifications';

type Kind = NotificationItem['kind'];
export const kindNames: Record<Kind, string> = {
  friend:'Amizades', invite:'Convites', update:'Estantes', comment:'Comentários', reply:'Respostas', reaction:'Reações',
};
export const kinds = Object.keys(kindNames) as Kind[];
export const intervals = [
  { value:'0', label:'Assim que possível' }, { value:'15', label:'A cada 15 minutos' },
  { value:'60', label:'A cada hora' }, { value:'1440', label:'Uma vez por dia' },
];
export type PushSettings = {
  publicKey: string;
  subscribed: boolean;
  kinds: Kind[];
  intervalMinutes: number;
};

export function parseSettings(value: unknown) {
  const data = value as PushSettings | null;
  if (!data || typeof data.subscribed !== 'boolean' || typeof data.publicKey !== 'string' ||
      !Array.isArray(data.kinds) || !data.kinds.length || data.kinds.some(k => !kinds.includes(k)) ||
      new Set(data.kinds).size !== data.kinds.length ||
      !intervals.some(i => Number(i.value) === data.intervalMinutes)) {
    throw new Error('Preferências de avisos indisponíveis.');
  }
  vapidKey(data.publicKey);
  return data;
}

export async function loadSettings(extension: boolean) {
  if (!extension && (!('Notification' in window) || !('PushManager' in window) || !('serviceWorker' in navigator))) {
    throw new Error('O navegador não oferece avisos. No iPhone, instale o Tomo na tela inicial.');
  }
  const session = snapshot();
  const device = await pushDevice(extension, {action:'read'});
  if (session !== snapshot()) throw new Error('Sessão encerrada.');
  const settings = parseSettings(await socialRequest('social_push_settings', {endpoint:device?.endpoint ?? ''}));
  return {settings, hasDevice:!!device};
}

export async function saveSettings(extension: boolean, settings: PushSettings, hasDevice: boolean) {
  const session = snapshot();
  parseSettings(settings);
  const device = await pushDevice(extension, {action:'subscribe', key:settings.publicKey});
  if (!device) throw new Error('O navegador não confirmou a inscrição.');
  try {
    if (session !== snapshot()) throw new Error('Sessão encerrada.');
    if (await socialRequest('social_push_save', {
      ...device, kinds: settings.kinds, interval_minutes: settings.intervalMinutes,
    }) !== true) throw new Error('Inscrição não confirmada. Confira o limite de cinco dispositivos por conta.');
  } catch (error) {
    if (!hasDevice) await pushDevice(extension, {action:'remove', endpoint:device.endpoint}).catch(() => {});
    throw error;
  }
}

export function disablePush(extension: boolean) {
  return stopPush(extension, async endpoint => await socialRequest('social_push_remove', {endpoint}) === true);
}
