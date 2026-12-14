import { useState } from 'react';
import { Check, CircleAlert, CircleCheck, Eye, Star, TriangleAlert } from 'lucide-react';
import { SelectDropdown } from '../components/SelectDropdown';
import { setVisibility } from './profileApi';
import { visibilityOptions, type Shelf, type Visibility } from './sharing';

type Props = { row: Shelf; reload: () => void; onNotice?: (message: string) => void };

export function VisibilityControls({ row, reload, onNotice }: Props) {
  const original = row.visibility ?? 'specific';
  const [visibility, setAudience] = useState<Visibility>(original);
  const [featured, setFeatured] = useState(!!row.featured);
  const [saving, setSaving] = useState(false);
  const [warning, setWarning] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const changed = original !== visibility;
  const options = visibilityOptions.filter(o => o.value !== 'specific' || original === 'specific');
  const canFeature = visibility === 'public' || visibility === 'friends';
  const dirty = changed || featured !== !!row.featured;

  async function save() {
    if (!dirty || saving) return;
    if (changed && !warning) return setWarning(true);
    setSaving(true);
    setError('');
    onNotice?.('');
    try {
      await setVisibility(row, visibility, featured);
      setSaved(true);
      onNotice?.('Publicação atualizada.');
      setWarning(false);
      reload();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return <details>
    <summary><Eye size={16}/> Visibilidade e destaque</summary>
    <fieldset className="profile-fields" disabled={saving}>
      <SelectDropdown ariaLabel="Visibilidade da estante" value={visibility} options={options}
        onChange={value => {
          setAudience(value);
          if (value === 'private' || value === 'specific') setFeatured(false);
          setWarning(false);
          setSaved(false);
          setError('');
        }} />
      <p className="field-hint">{options.find(o => o.value === visibility)?.description}</p>
      {canFeature && <label className="profile-feature">
        <input type="checkbox" checked={featured} onChange={e => { setFeatured(e.target.checked); setSaved(false); }}/>
        <Star size={16}/> Destacar no meu perfil
      </label>}
      {warning && <div role="alert" className="share-warning">
        <TriangleAlert size={16}/> {visibility === 'public'
          ? 'Qualquer pessoa com login no Tomo poderá encontrar esta estante em Explorar e nas recomendações, ver e copiar os links.'
          : visibility === 'friends' ? 'Seus amigos atuais e futuros poderão ver a estante no feed e copiar os links.'
          : 'Somente você poderá consultar esta publicação.'}
        {original === 'specific' && ' Os convites, as atribuições e o histórico de colaboração serão apagados. Você perderá a opção de restaurar links e as conversas privadas ficarão inacessíveis. Para voltar a convidar, crie outra publicação.'}
        {' '}Cópias já salvas serão mantidas.
      </div>}
      {error && <p className="field-error" role="alert"><CircleAlert size={16}/> {error}</p>}
      {saved && !onNotice && <p className="social-success" role="status"><CircleCheck size={16}/> Publicação atualizada.</p>}
      {dirty && !saved && <div className="social-controls">
        <button type="button" className="btn btn-primary" onClick={() => void save()}>
          <Check size={16}/>{warning ? 'Confirmar visibilidade' : changed ? 'Revisar alteração' : 'Salvar destaque'}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => {
          setAudience(original);
          setFeatured(!!row.featured);
          setWarning(false);
          setError('');
        }}>Cancelar</button>
      </div>}
    </fieldset>
  </details>;
}
