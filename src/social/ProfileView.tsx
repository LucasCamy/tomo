import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, Ban, BookOpen, Camera, Cat, Check, CircleAlert, CircleCheck, Coffee, Compass, Eye,
  Flag, Globe, Inbox, Library, Moon, Pencil, RefreshCw, Send, Share2, Star, UserCheck,
  UserMinus, UserPlus, Users, X,
} from 'lucide-react';
import {
  avatarPresets, editProfile, loadProfile, prepareAvatar, profileShelves, validPhoto,
  type ProfileData, type ProfileTab,
} from './profileApi';
import { InteractionList } from './Interactions';
import { ShelfCard } from './Shelves';
import type { SocialAction } from './socialApi';
import '../styles/profile.css';

type Props = {
  handle: string;
  self: string;
  origin?: string;
  focusVisibility?: 'public' | 'friends';
  focusShelf?: string;
  onBack: () => void;
  onAction: (action: SocialAction, handle: string) => void;
  onReport: (handle: string) => void;
  onShare: (handle: string, reload: () => void) => void;
  onSaved: () => void;
};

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

function EditDetails({ profile, done }: { profile: ProfileData['profile']; done: (saved: boolean) => void }) {
  const [bio, setBio] = useState(profile.bio);
  const [avatar, setAvatar] = useState(profile.avatar);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const picker = useRef<HTMLInputElement>(null);

  async function update(file?: File) {
    setBusy(true);
    setError('');
    try {
      if (file) setAvatar(await prepareAvatar(file));
      else {
        await editProfile(bio, avatar);
        done(true);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <form onSubmit={e => { e.preventDefault(); if (!busy) void update(); }}>
    <fieldset className="profile-fields" disabled={busy}>
      <legend>Avatar e biografia</legend>
      <div className="profile-presets">
        {avatarPresets.map(value => <button key={value} type="button" aria-pressed={avatar === value}
          aria-label={presets[value][0]} title={presets[value][0]}
          onClick={() => { setAvatar(value); setError(''); }}>
          <ProfileAvatar name={profile.name} avatar={value}/>
        </button>)}
        {validPhoto(avatar) && <ProfileAvatar name={profile.name} avatar={avatar}/>}
        <input ref={picker} type="file" hidden accept="image/jpeg,image/webp,image/png" onChange={e => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void update(file);
        }}/>
        <button className="btn btn-secondary" type="button" onClick={() => picker.current?.click()}>
          <Camera size={16}/> Escolher foto
        </button>
      </div>
      <p className="field-hint">JPEG, PNG ou WebP de até 5 MB. A foto será recortada ao centro. Selecione a inicial para remover a foto.</p>
      <label className="field-label">Biografia
        <input className="text-input" value={bio} maxLength={160} placeholder="O que você gosta de ler?"
          onChange={e => setBio(e.target.value)}/>
      </label>
      <p className="field-hint"><Globe size={15}/> Seu avatar e sua biografia ficam visíveis no perfil para quem tem login no Tomo.</p>
      {error && <p className="field-error" role="alert"><CircleAlert size={16}/> {error}</p>}
      <div className="social-controls">
        <button className="btn btn-primary"><Check size={16}/>Salvar perfil</button>
        <button type="button" className="btn btn-ghost" onClick={() => done(false)}>Cancelar</button>
      </div>
    </fieldset>
  </form>;
}

function ContactActions({ relation, handle, onShare, onAction, onReport, reload }: Props & { relation: ProfileData['relation']; reload: () => void }) {
  const act = (action: SocialAction) => () => onAction(action, handle);
  return <div className="social-controls">
    {relation === 'friend' && <>
      <button className="btn btn-primary" onClick={() => onShare(handle, reload)}><Share2 size={16}/>Compartilhar estante</button>
      <button className="btn btn-secondary" onClick={act('remove')}><UserMinus size={16}/>Remover amizade</button>
    </>}
    {relation === 'incoming' && <>
      <button className="btn btn-primary" onClick={act('accept')}><Check size={16}/>Aceitar pedido</button>
      <button className="btn btn-secondary" onClick={act('decline')}><X size={16}/>Recusar pedido</button>
    </>}
    {relation === 'outgoing' && <button className="btn btn-secondary" onClick={act('cancel')}><X size={16}/>Cancelar pedido</button>}
    {relation === 'none' && <button className="btn btn-primary" onClick={act('request')}><UserPlus size={16}/>Adicionar amigo</button>}
    <button className="btn btn-ghost" onClick={act('block')}><Ban size={16}/>Bloquear</button>
    <button className="btn btn-ghost" onClick={() => onReport(handle)}><Flag size={16}/>Denunciar</button>
  </div>;
}

const tabs = {
  all: ['Minhas publicações', Library, 'Suas estantes publicadas no Tomo Social aparecerão aqui.'],
  public: ['Públicas', Globe, 'Nenhuma estante pública.'],
  friends: ['Para amigos', Users, 'Nenhuma estante exclusiva para amigos.'],
  received: ['Recebidas', Inbox, 'Você ainda não recebeu estantes desta pessoa.'],
  sent: ['Enviadas', Send, 'Você ainda não enviou estantes para esta pessoa.'],
} as const;

function ProfileContent(props: Props & { data: ProfileData; reload: () => void }) {
  const { data: { profile, relation, shelves }, reload, onSaved } = props;
  const mine = relation === 'self';
  const [preview, setPreview] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const [selected, setSelected] = useState<ProfileTab>(props.focusVisibility ?? 'public');
  const [notice, setNotice] = useState('');
  const choices: ProfileTab[] = mine ? [preview ? 'public' : 'all'] : relation === 'friend'
    ? ['public', 'friends', 'received', 'sent'] : ['public', 'received', 'sent'];
  const active = choices.includes(selected) ? selected : choices[0];
  const rows = profileShelves(shelves, active);
  const publicCount = profileShelves(shelves, 'public').length;
  const [label, Icon, empty] = tabs[active];
  const target = useRef<HTMLElement>(null);
  const expected = props.focusVisibility ?? 'public';
  const requested = active === expected ? props.focusShelf : undefined;
  const missing = props.focusShelf && selected === expected &&
    (!requested || !rows.some(row => row.id === requested));

  useEffect(() => {
    if (!target.current) return;
    target.current.focus({ preventScroll: true });
    target.current.scrollIntoView({ block: 'start' });
  }, [props.focusShelf]);

  return <>
    <section className="social-card profile-card" aria-label="Perfil">
      <div className="social-identity">
        <ProfileAvatar name={profile.name} avatar={profile.avatar}/>
        <div>
          <h2>{profile.name}</h2>
          <span className="social-handle">@{profile.handle}</span>
        </div>
      </div>
      {profile.bio && <p className="profile-bio">{profile.bio}</p>}
      <div className="profile-stats">
        {relation === 'friend' && <span className="social-success"><UserCheck size={16}/>Amigos</span>}
        <span><Users size={16}/> {profile.friendCount} {profile.friendCount === 1 ? 'amigo' : 'amigos'}</span>
        <span><Globe size={16}/> {publicCount} {publicCount === 1 ? 'estante pública' : 'estantes públicas'}</span>
      </div>
      {mine ? editing ? <EditDetails profile={profile} done={ok => {
        setEditing(false);
        setSaved(ok);
        if (ok) { reload(); onSaved(); }
      }}/> : <>
        {preview && <p className="field-hint" role="status">Prévia para visitantes que não são seus amigos. Apenas estantes públicas aparecem aqui.</p>}
        <div className="social-controls">
          {!preview && <button className="btn btn-secondary" onClick={() => { setSaved(false); setEditing(true); }}>
            <Pencil size={16}/>Editar avatar e biografia
          </button>}
          <button className="btn btn-secondary" aria-pressed={preview} onClick={() => { setNotice(''); setSaved(false); setPreview(!preview); }}>
            <Eye size={16}/>{preview ? 'Sair da prévia' : 'Ver como visitante'}
          </button>
        </div>
        {saved && <p className="social-success" role="status"><CircleCheck size={16}/>Perfil atualizado.</p>}
      </> : !props.self ? <p className="field-hint">Crie seu perfil em Social para adicionar amigos e interagir.</p> : <ContactActions {...props} relation={relation}/>}
    </section>
    {choices.length > 1 && <nav className="social-tabs profile-tabs" aria-label="Estantes do perfil">
      {choices.map(key => {
        const [title, Symbol] = tabs[key];
        return <button key={key} className="btn" aria-pressed={key === active} onClick={() => { setNotice(''); setSelected(key); }}>
          <Symbol size={16}/>{title}
        </button>;
      })}
    </nav>}
    <section className="social-card profile-list" aria-label={label}>
      <h2><Icon size={19}/> {label} <span className="social-count">{rows.length}</span></h2>
      {notice && <p className="social-success" role="status"><CircleCheck size={16}/> {notice}</p>}
      {missing && <p className="share-warning" role="status"><CircleAlert size={16}/> Esta estante mudou de visibilidade ou não está mais disponível. Volte à lista para atualizar os resultados.</p>}
      {!missing && !rows.length && <p className="social-empty">{empty}</p>}
      <InteractionList rows={shelves} canInteract={!mine && !!props.self}>
        {rows.map(row => <ShelfCard key={row.id + '-' + row.revision + '-' + preview} row={row}
          cardRef={row.id === requested ? target : undefined} expandLinks={row.id === requested}
          reload={reload} preview={preview} onNotice={setNotice}/>)}
      </InteractionList>
    </section>
  </>;
}

export function ProfileView(props: Props) {
  const { handle, self, onBack } = props;
  const [data, setData] = useState<ProfileData>();
  const [error, setError] = useState('');
  const request = useRef(0);
  const back = useRef<HTMLButtonElement>(null);

  const reload = useCallback(async () => {
    const id = ++request.current;
    try {
      const next = await loadProfile(handle);
      if (id !== request.current) return;
      if ((next.relation === 'self') !== (self === handle)) throw new Error('O perfil mudou. Volte à área social.');
      setData(next);
      setError('');
    } catch (err) {
      if (id !== request.current) return;
      setData(undefined);
      setError((err as Error).message);
    }
  }, [handle, self]);

  useEffect(() => {
    back.current?.focus();
    void reload();
    const refresh = () => { if (!document.hidden && navigator.onLine) void reload(); };
    const offline = () => {
      request.current++;
      setData(undefined);
      setError('Conecte-se à internet para consultar este perfil.');
    };
    window.addEventListener('offline', offline);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    const timer = window.setInterval(refresh, 30000);
    return () => {
      request.current++;
      clearInterval(timer);
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [reload]);

  return <>
    <div className="social-toolbar">
      <button ref={back} className="btn btn-ghost" onClick={onBack}><ArrowLeft size={16}/>{props.origin === 'feed' ? 'Voltar ao feed' : props.origin === 'explore' ? 'Voltar a Explorar' : 'Voltar ao Social'}</button>
      <button className="btn btn-secondary" onClick={() => void reload()}><RefreshCw size={16}/>Atualizar perfil</button>
    </div>
    {error ? <p className="field-error" role="alert"><CircleAlert size={16}/> {error}</p>
      : data?.profile.handle === handle ? <ProfileContent key={handle} {...props} data={data} reload={reload}/>
      : <p role="status">Carregando perfil…</p>}
  </>;
}
