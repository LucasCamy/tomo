import { useMemo, useRef, useState } from 'react';
import {
  BookOpen, Camera, Cat, Check, CircleAlert, Coffee, Compass, ExternalLink, Globe, ImagePlus,
  Moon, Palette, Star, X,
} from 'lucide-react';
import {
  accents, avatarPresets, editProfile, preparePhoto, publicWorks, validPhoto, workKey,
  type ProfileData, type Showcase, type ProfileShelf,
} from './profileApi';

const presets = {
  '': ['Inicial', null], book: ['Livro', BookOpen], cat: ['Gato', Cat], coffee: ['Café', Coffee],
  moon: ['Lua', Moon], compass: ['Bússola', Compass], star: ['Estrela', Star],
} as const;

export function ProfileAvatar({ name, avatar = '' }: { name: string; avatar?: string }) {
  const key = avatarPresets.find(value => value === avatar) ?? '';
  const Icon = presets[key][1];
  return <span aria-hidden="true" className="social-avatar">
    {Icon ? <Icon size="1.2em"/> : typeof avatar === 'string' && validPhoto(avatar)
      ? <img src={avatar} alt="" /> : Array.from(name.trim())[0]?.toUpperCase()}
  </span>;
}

export function FavoriteWorks({ favorites }: Pick<Showcase, 'favorites'>) {
  if (!favorites.length) return null;
  return <section className="profile-works" aria-label="Obras favoritas">
    <h3><Star size={17}/> Obras favoritas</h3>
    <ul>{favorites.map(work => <li key={workKey(work)}>
      <a href={work.url} rel="noopener noreferrer" target="_blank">
        <span>{work.title}<small>{new URL(work.url).hostname}</small></span><ExternalLink size={16}/>
      </a>
    </li>)}</ul>
  </section>;
}

function WorkPicker({ shelves, selected, onChange }: {
  shelves: ProfileShelf[];
  selected: Showcase['favorites'];
  onChange: (favorites: Showcase['favorites']) => void;
}) {
  const [query, setQuery] = useState('');
  const works = useMemo(() => publicWorks(shelves), [shelves]);
  const names = new Map(shelves.map(row => [row.id, row.title]));
  const keys = new Set(selected.map(workKey));
  const search = query.trim().toLowerCase();
  const options = [...works].filter(([,work]) => [work.title, work.url, names.get(work.shelf)]
    .some(text => text?.toLowerCase().includes(search)));
  const remove = (key: string) => onChange(selected.filter(row => workKey(row) !== key));
  return <div className="profile-picker">
    <div className="field-label" aria-live="polite">Obras favoritas ({selected.length}/6)</div>
    {!!selected.length && <div className="social-controls">
      {selected.map(work => <button key={workKey(work)} className="btn btn-secondary" type="button"
        aria-label={'Remover dos destaques ' + work.title} onClick={() => remove(workKey(work))}>
        <X size={15}/><span>{work.title}</span>
      </button>)}
    </div>}
    {!works.size ? <p className="field-hint">Publique uma estante pública para destacar obras aqui.</p> : <>
      <p className="field-hint">Selecione até seis links das suas estantes públicas. A ordem segue sua seleção.</p>
      <input className="text-input" type="search" aria-label="Buscar obras públicas"
        placeholder="Buscar obra ou estante" value={query} onChange={e => setQuery(e.target.value)}/>
      {!options.length ? <p className="field-hint">Nenhuma obra encontrada.</p> :
        <div className="profile-options">
          {options.map(([key, work]) => <label key={key} className="profile-feature">
            <input type="checkbox" checked={keys.has(key)} disabled={keys.size >= 6 && !keys.has(key)}
              onChange={e => e.target.checked ? onChange([...selected, work]) : remove(key)}/>
            <span>{work.title}<small>{names.get(work.shelf)} · {work.url}</small></span>
          </label>)}
        </div>}
    </>}
  </div>;
}

function PhotoPicker({ kind, onFile }: { kind: 'avatar' | 'banner'; onFile: (file: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return <>
    <input ref={input} type="file" hidden accept="image/jpeg,image/webp,image/png" onChange={e => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (file) onFile(file);
    }}/>
    <button className="btn btn-secondary" type="button" onClick={() => input.current?.click()}>
      {kind === 'avatar' ? <><Camera size={16}/>Escolher foto</> : <><ImagePlus size={16}/>Escolher banner</>}
    </button>
  </>;
}

export function EditDetails({ profile, shelves, done }: Pick<ProfileData,'profile'|'shelves'> & {
  done: (saved: boolean) => void;
}) {
  const [bio, setBio] = useState(profile.bio);
  const [avatar, setAvatar] = useState(profile.avatar);
  const [accent, setAccent] = useState(profile.accent);
  const [banner, setBanner] = useState(profile.banner);
  const [showStats, setShowStats] = useState(profile.showStats);
  const [favorites, setFavorites] = useState(profile.favorites);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function update(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <form onSubmit={e => {
    e.preventDefault();
    void update(async () => {
      await editProfile({ bio, avatar, accent, banner, showStats, favorites }, shelves);
      done(true);
    });
  }}>
    <fieldset className="profile-fields" disabled={busy}>
      <legend><Palette size={17}/> Personalizar perfil</legend>
      <p className="field-hint"><Globe size={15}/> As informações desta seção ficam visíveis para quem tem login no Tomo.</p>
      <div className="profile-presets">
        {avatarPresets.map(value => <button key={value} type="button" aria-pressed={avatar === value}
          aria-label={presets[value][0]} title={presets[value][0]}
          onClick={() => { setAvatar(value); setError(''); }}>
          <ProfileAvatar name={profile.name} avatar={value}/>
        </button>)}
        {validPhoto(avatar) && <ProfileAvatar name={profile.name} avatar={avatar}/>}
        <PhotoPicker kind="avatar" onFile={file => void update(async () => setAvatar(await preparePhoto(file, 'avatar')))}/>
      </div>
      <p className="field-hint">Foto e banner em JPEG, PNG ou WebP de até 5 MB, com recorte central. Selecione a inicial para remover a foto.</p>
      {banner && <img className="profile-banner" src={banner} alt="Prévia do banner"/>}
      <div className="social-controls">
        <PhotoPicker kind="banner" onFile={file => void update(async () => setBanner(await preparePhoto(file, 'banner')))}/>
        {banner && <button className="btn btn-ghost" type="button" onClick={() => setBanner('')}><X size={16}/>Remover banner</button>}
      </div>
      <div className="profile-colors" role="group" aria-label="Cor do perfil">
        {(Object.keys(accents) as Showcase['accent'][]).map(value => <button key={value} type="button"
          className="btn btn-secondary" data-accent={value} aria-pressed={accent === value} onClick={() => setAccent(value)}>
          <span>{accent === value && <Check size={14}/>}</span>{accents[value]}
        </button>)}
      </div>
      <label className="field-label">Biografia
        <input className="text-input" value={bio} maxLength={160} placeholder="O que você gosta de ler?"
          onChange={e => setBio(e.target.value)}/>
      </label>
      <label className="profile-feature">
        <input type="checkbox" checked={showStats} onChange={e => setShowStats(e.target.checked)}/>
        Mostrar estatísticas das estantes públicas, obras e curtidas
      </label>
      <WorkPicker shelves={shelves} selected={favorites} onChange={setFavorites}/>
      {error && <p className="field-error" role="alert"><CircleAlert size={16}/> {error}</p>}
      <div className="social-controls">
        <button className="btn btn-primary"><Check size={16}/>Salvar perfil</button>
        <button type="button" className="btn btn-ghost" onClick={() => done(false)}>Cancelar</button>
      </div>
    </fieldset>
  </form>;
}
