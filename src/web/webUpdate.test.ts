import { afterEach, describe, expect, it, vi } from 'vitest';
import { activateUpdate, watchUpdates, type WebUpdate } from './webUpdate';

class WorkerStub extends EventTarget {
  postMessage = vi.fn();
  constructor(public state: ServiceWorkerState) { super(); }
  change(state: ServiceWorkerState) {
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }
}

function fixture() {
  const service = new EventTarget();
  const active = new WorkerStub('activated');
  const next = new WorkerStub('installing');
  const slots: Record<'active' | 'waiting' | 'installing', WorkerStub | null> = {
    active, waiting: null, installing: null,
  };
  const registration = Object.assign(new EventTarget(), slots);
  const ready = vi.fn(), update = vi.fn();
  const watch = () => watchUpdates(registration as unknown as ServiceWorkerRegistration,
    service as ServiceWorkerContainer, 'atual', ready, update);
  const reply = (source: WorkerStub, build: string) => {
    const message = Object.assign(new Event('message'), {
      source, data: { type: 'tomo-build', build, release: '2.12.1' },
    });
    service.dispatchEvent(message);
  };
  return { active, next, registration, ready, update, watch, reply };
}

describe('aviso de atualização da Web', () => {
  it('prepara o modo offline sem oferecer o próprio build na primeira instalação', () => {
    const { next, registration, ready, update, watch, reply } = fixture();
    registration.active = null;
    registration.installing = next;
    const stop = watch();
    expect(update).not.toHaveBeenCalled();
    registration.active = next;
    registration.installing = null;
    next.change('activated');
    reply(next, 'atual');
    expect(ready).toHaveBeenCalledWith(true);
    expect(update).toHaveBeenCalledWith(undefined);
    stop();
  });

  it('espera a instalação completa, ignora respostas antigas e remove listeners', () => {
    const { active, next, registration, update, watch, reply } = fixture();
    const stop = watch();
    registration.installing = next;
    registration.dispatchEvent(new Event('updatefound'));
    expect(next.postMessage).not.toHaveBeenCalled();
    registration.installing = null;
    registration.waiting = next;
    next.change('installed');
    expect(next.postMessage).toHaveBeenCalledWith({type:'tomo-build'});
    reply(active, 'atual');
    expect(update).not.toHaveBeenCalled();
    reply(next, 'novo');
    expect(update).toHaveBeenCalledWith({worker:next,build:'novo',release:'2.12.1'});
    stop();
    reply(next, 'novo');
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('também reconhece uma versão que já aguardava quando a janela abriu', () => {
    const { next, registration, watch, update, reply } = fixture();
    next.change('installed');
    registration.waiting = next;
    const stop = watch();
    reply(next, 'novo');
    expect(update).toHaveBeenCalledWith(expect.objectContaining({build:'novo'}));
    stop();
  });
});

describe('Atualizar agora', () => {
  afterEach(() => vi.useRealTimers());
  const activate = (worker: WorkerStub) => activateUpdate({worker,build:'novo',release:'2.12.1'} as unknown as WebUpdate);

  it('só libera a recarga após confirmar a ativação do build escolhido', async () => {
    const worker = new WorkerStub('installed');
    const reload = vi.fn();
    const done = activate(worker).then(reload);
    expect(worker.postMessage).toHaveBeenCalledWith({type:'tomo-activate',build:'novo'});
    worker.change('activating');
    await Promise.resolve();
    expect(reload).not.toHaveBeenCalled();
    worker.change('activated');
    await done;
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('permite recarregar outra aba depois, sem reativar o worker', async () => {
    const worker = new WorkerStub('activated');
    await activate(worker);
    expect(worker.postMessage).not.toHaveBeenCalled();
  });

  it('mantém a página aberta se a troca falhar ou não for confirmada', async () => {
    vi.useFakeTimers();
    const worker = new WorkerStub('installed');
    const result = activate(worker);
    vi.advanceTimersByTime(15000);
    await expect(result).rejects.toThrow('Tente novamente');
    const retry = activate(worker);
    worker.change('redundant');
    await expect(retry).rejects.toThrow('Tente novamente');
  });
});
