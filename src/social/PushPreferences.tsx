import { useEffect, useState } from 'react';
import { Bell, BellOff, Check, CircleAlert, CircleCheck, RefreshCw } from 'lucide-react';
import { SelectDropdown } from '../components/SelectDropdown';
import { disablePush, intervals, kindNames, kinds, loadSettings, saveSettings, type PushSettings } from './pushApi';

export function PushPreferences({ extension }: { extension:boolean }) {
  const [settings, setSettings] = useState<PushSettings>();
  const [hasDevice, setDevice] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    setError('');
    loadSettings(extension).then(({settings,hasDevice}) => {
      if (active) { setSettings(settings); setDevice(hasDevice); }
    }).catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [extension, revision]);

  async function apply(enable: boolean) {
    if (!settings || busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (enable) await saveSettings(extension, settings, hasDevice);
      else await disablePush(extension);
      setSettings({...settings,subscribed:enable});
      setDevice(enable);
      setNotice(enable ? 'Preferências salvas neste dispositivo.' : 'Avisos desativados neste dispositivo.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Falha ao salvar os avisos.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="push-settings" aria-label="Avisos em segundo plano">
    <p className="field-hint">Receba avisos genéricos mesmo com o Tomo fechado. Ao ativar, o navegador envia ao Tomo o endereço e as chaves da inscrição. O serviço de notificações do navegador entrega os avisos.</p>
    <p className="field-hint">Uma conta por instalação. Ativar substitui a conta anterior. Sair do Social desativa os avisos aqui. Fechar a aba mantém os avisos ativos.</p>
    {settings ? <>
      <p className={settings.subscribed ? 'social-success' : 'field-hint'}>
        {settings.subscribed ? <><Bell size={16}/> Avisos ativos nesta conta</> : <><BellOff size={16}/> Avisos inativos nesta conta</>}
      </p>
      <fieldset disabled={busy}>
        <legend className="field-label">Receber avisos de</legend>
        <div className="push-kinds">
          {kinds.map(kind => <label key={kind} className="profile-feature">
            <input type="checkbox" checked={settings.kinds.includes(kind)}
              onChange={e => setSettings({...settings,kinds:e.target.checked
                ? [...settings.kinds,kind] : settings.kinds.filter(k => k !== kind)})}/>
            {kindNames[kind]}
          </label>)}
        </div>
        <label className="field-label" htmlFor="push-frequency">Frequência máxima</label>
        <SelectDropdown id="push-frequency" options={intervals} value={String(settings.intervalMinutes)}
          onChange={value => setSettings({...settings,intervalMinutes:Number(value)})}/>
        {!settings.kinds.length && <p className="field-hint">Escolha pelo menos um tipo para ativar os avisos.</p>}
        <div className="social-controls">
          <button className="btn btn-primary" disabled={!settings.kinds.length} onClick={() => void apply(true)}>
            {settings.subscribed ? <><Check size={16}/>Salvar preferências</> : <><Bell size={16}/>Ativar avisos</>}
          </button>
          {hasDevice && <button className="btn btn-secondary" onClick={() => void apply(false)}>
            <BellOff size={16}/>Desativar neste dispositivo
          </button>}
        </div>
      </fieldset>
    </> : error ? <button className="btn btn-secondary" onClick={() => setRevision(value => value+1)}>
      <RefreshCw size={16}/>Tentar novamente</button> : <p role="status">Consultando preferências…</p>}
    {error && <p className="field-error" role="alert"><CircleAlert size={16}/>{error}</p>}
    {notice && <p className="social-success" role="status"><CircleCheck size={16}/>{notice}</p>}
  </section>;
}
