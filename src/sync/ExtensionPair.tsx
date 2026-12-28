import { storeId } from '../lib/extensionIds';
import { NativePanel, CoverPanel } from './NativePanel';
import { settings } from './auto';
import { useEffect, useState } from 'react';
import { AlertCircle, CircleCheck, Copy, Download, ExternalLink } from 'lucide-react';
import { deleteMetaValue, getMetaValue, PAIR_KEY, RECOVERY_KEY, setMetaValue } from '../lib/db';
import { site, type Pair } from './bridge';

export function Recovery() {
  const [available, setAvailable] = useState(false);
  useEffect(() => { void getMetaValue(RECOVERY_KEY).then(v => setAvailable(Boolean(v))); }, []);
  if (!available) return null;
  return <button type="button" className="btn btn-secondary" onClick={async () => {
    const data = await getMetaValue(RECOVERY_KEY);
    if (!data) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    a.download = 'tomo-antes-da-sincronizacao.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }}><Download size={16} /> Baixar cópia anterior à ativação</button>;
}

export function ExtensionPair() {
  const [direct, setDirect] = useState(false);
  const [pair, setPair] = useState<Pair>();
  const [message, setMessage] = useState('');
  useEffect(() => {
    const refresh = async () => {
      setDirect(Boolean((await settings())?.enabled));
      const value = await getMetaValue<Pair>(PAIR_KEY);
      setPair(value && value.until > Date.now() ? value : undefined);
    };
    void refresh();
    const timer = setInterval(refresh, 3000);
    return () => clearInterval(timer);
  }, []);
  const code = pair ? chrome.runtime.id + '.' + pair.secret : '';
  return <section className="sync-section" aria-label="Sincronização pelo Google Drive">
    <h3 className="shortcuts-section-title">Google Drive · Opcional</h3>
    <NativePanel paired={Boolean(pair)}/>
    <CoverPanel />
    {!direct && <details open={Boolean(pair)}>
      <summary>Parear pelo Tomo Web (alternativa)</summary>
      <div className="sync-section">
        {pair?.last ? <div className="sync-alert sync-alert--success">
          <span className="sync-alert-head"><CircleCheck size={16} /> Extensão pareada</span>
          <span>Última troca com o Tomo Web em {new Date(pair.last).toLocaleString('pt-BR')}. Para atualizar o Drive, mantenha o Tomo Web conectado neste perfil.</span>
        </div> : <>
          <p className="field-hint">As duas estantes serão unidas, inclusive notas e capas. Depois, edições e exclusões serão compartilhadas com a conta escolhida. Mantenha uma aba do Tomo Web aberta neste perfil para sincronizar.</p>
          {!pair ? <button className="btn btn-primary" onClick={async () => {
            const value = { secret: crypto.randomUUID(), until: Date.now() + 600000 };
            await setMetaValue(PAIR_KEY, value);
            setPair(value);
          }}>Gerar código de pareamento</button> : <>
            <label className="field-label" htmlFor="pair-code">Código válido por 10 minutos. Não compartilhe.</label>
            <input className="text-input" readOnly id="pair-code" value={code} onFocus={e => e.target.select()} />
            <button className="btn btn-primary" onClick={async () => {
              try { await navigator.clipboard.writeText(code); setMessage('Código copiado.'); }
              catch { setMessage('Selecione o código e use Ctrl+C.'); }
            }}><Copy size={16} /> Copiar código</button>
            <span role="status">{message}</span>
            <p className="field-hint">No Tomo Web, abra Backup e manutenção → Drive. Conecte sua conta e cole o código gerado aqui.</p>
          </>}
        </>}
        <a className="btn btn-secondary" href={site} target="_blank" rel="noreferrer"><ExternalLink size={16} /> Abrir Tomo Web</a>
        {pair && <button className="btn btn-secondary" onClick={async () => {
          await deleteMetaValue(PAIR_KEY); setPair(undefined); setMessage('');
        }}><AlertCircle size={16} /> {pair.last ? 'Desparear sem apagar links' : 'Cancelar código'}</button>}
      </div>
    </details>}
    {chrome.runtime.id !== storeId && <details className="local-status-box install-guide">
      <summary>Como atualizar sem perder os links?</summary>
      <p>Exporte o JSON. Para esta instalação, use o ZIP <strong>{chrome.runtime.getManifest().key ? 'instalar' : 'atualizar'}</strong>. Em chrome://extensions, confira a pasta atual nos detalhes do Tomo. Substitua os arquivos nessa mesma pasta e recarregue a extensão. Não clique em Remover.</p>
    </details>}
    <Recovery />
  </section>;
}
