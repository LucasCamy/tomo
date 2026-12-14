import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Bell, Bookmark, CircleAlert, Heart, Users } from 'lucide-react';
import { flags, getInteractions, setInteraction, type Action, type Interaction } from './interactionApi';
import '../styles/interactions.css';

type Context = {
  values: Map<string, Interaction>;
  canInteract: boolean;
  changed: (result: Interaction) => void;
};
const Interactions = createContext<Context | null>(null);

type Props = {
  rows?: readonly ({ id: string; visibility?: string } | { handle: string })[];
  canInteract?: boolean;
  onChange?: (result: Interaction) => void;
  children: ReactNode;
};

export function InteractionList({ rows, canInteract = false, children, onChange }: Props) {
  const [values, setValues] = useState(new Map<string, Interaction>());
  const [failed, setFailed] = useState(false);
  // Uma consulta em andamento não deve sobrescrever o resultado de um clique mais recente.
  const changedSinceLoad = useRef(new Set<string>());
  useEffect(() => {
    let active = true;
    const changed = new Set<string>();
    changedSinceLoad.current = changed;
    const ids = rows?.flatMap(row => 'id' in row &&
      (!('visibility' in row) || row.visibility === 'public') ? [row.id] : []) ?? [];
    getInteractions(ids).then(data => {
      if (!active) return;
      setFailed(false);
      setValues(previous => {
        const next = new Map(data.map(row => [row.shelf_id, row]));
        for (const id of changed) {
          const saved = previous.get(id);
          if (saved) next.set(id, saved);
        }
        return next;
      });
    }).catch(() => {
      if (active) { setValues(new Map()); setFailed(true); }
    });
    return () => { active = false; };
  }, [rows]);

  function changed(result: Interaction) {
    changedSinceLoad.current.add(result.shelf_id);
    setValues(previous => new Map(previous).set(result.shelf_id, result));
    onChange?.(result);
  }

  return <Interactions.Provider value={{ values, canInteract, changed }}>
    {failed && <p className="field-error" role="alert"><CircleAlert size={16}/> Interações indisponíveis. Atualize a lista.</p>}
    {children}
  </Interactions.Provider>;
}

const actions = [
  ['like', Heart, 'Curtir', 'Curtida'],
  ['favorite', Bookmark, 'Favoritar', 'Favorita'],
  ['follow', Bell, 'Seguir', 'Seguindo'],
] as const;

export function InteractionBar({ id, title }: { id: string; title: string }) {
  const context = useContext(Interactions);
  const value = context?.values.get(id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!context || !value) return null;

  async function toggle(action: Action, enabled: boolean) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      context?.changed(await setInteraction(id, action, enabled));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível salvar.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="shelf-interactions">
    <div className="shelf-totals">
      <span><Heart size={15}/>{value.likes} {value.likes === 1 ? 'curtida' : 'curtidas'}</span>
      <span><Users size={15}/>{value.followers} {value.followers === 1 ? 'seguidor' : 'seguidores'}</span>
    </div>
    {context.canInteract && <div className="shelf-toggles" role="group" aria-label={'Interações com ' + title}>
      {actions.map(([action, Icon, label, selected]) => {
        const pressed = value[flags[action]];
        return <button key={action} type="button" disabled={busy} className="btn btn-secondary"
          aria-pressed={pressed} aria-label={label + ' ' + title}
          title={action === 'follow' ? 'Receber avisos de novas obras' : label}
          onClick={() => void toggle(action, !pressed)}>
          <Icon size={17} fill={pressed ? 'currentColor' : 'none'} aria-hidden="true"/>{pressed ? selected : label}
        </button>;
      })}
    </div>}
    {error && <p className="field-error" role="alert"><CircleAlert size={16}/> {error}</p>}
  </div>;
}
