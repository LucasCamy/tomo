import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, Ban, BookOpen, Check, CircleAlert, CircleCheck, Eye, Heart,
  Flag, Globe, Inbox, Library, Palette, RefreshCw, Send, Share2, UserCheck,
  UserMinus, UserPlus, Users, X,
} from 'lucide-react';
import {
  loadProfile, profileShelves,
  type ProfileData, type ProfileTab,
} from './profileApi';
import { InteractionList } from './Interactions';
import { EditDetails, FavoriteWorks, ProfileAvatar } from './ProfileShowcase';
import { MoreActions } from './MoreActions';
import { ShelfCard } from './Shelves';
import type { SocialAction } from './socialApi';
import '../styles/profile.css';

type Props = {
  handle: string;
  self: string;
  origin?: string;
  focusVisibility?: 'public' | 'friends';
  focusShelf?: string;
  customize?: boolean;
  onBack: () => void;
  onAction: (action: SocialAction, handle: string) => void;
  onReport: (handle: string) => void;
  onShare: (handle: string, reload: () => void) => void;
  onSaved: () => void;
};

function ContactActions({ relation, handle, onShare, onAction, onReport, reload }: Props & { relation: ProfileData['relation']; reload: () => void }) {
  const act = (action: SocialAction) => () => onAction(action, handle);
  return <div className="social-controls">
    {relation === 'friend' && <>
      <button className="btn btn-primary" onClick={() => onShare(handle, reload)}><Share2 size={16}/>Compartilhar estante</button>
    </>}
    {relation === 'incoming' && <>
      <button className="btn btn-primary" onClick={act('accept')}><Check size={16}/>Aceitar pedido</button>
      <button className="btn btn-secondary" onClick={act('decline')}><X size={16}/>Recusar pedido</button>
    </>}
    {relation === 'outgoing' && <button className="btn btn-secondary" onClick={act('cancel')}><X size={16}/>Cancelar pedido</button>}
    {relation === 'none' && <button className="btn btn-primary" onClick={act('request')}><UserPlus size={16}/>Adicionar amigo</button>}
    <MoreActions label={'@' + handle}>
      {relation === 'friend' && <button onClick={act('remove')}><UserMinus/>Remover amizade</button>}
      <button className="is-danger" onClick={act('block')}><Ban size={16}/>Bloquear</button>
      <button onClick={() => onReport(handle)}><Flag/>Denunciar</button>
    </MoreActions>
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
  const [editing, setEditing] = useState(mine && !!props.customize);
  const [saved, setSaved] = useState(false);
  const [selected, setSelected] = useState<ProfileTab>(props.focusVisibility ?? 'public');
  const [notice, setNotice] = useState('');
  const choices: ProfileTab[] = mine ? [preview ? 'public' : 'all'] : relation === 'friend'
    ? ['public', 'friends', 'received', 'sent'] : ['public', 'received', 'sent'];
  const active = choices.includes(selected) ? selected : choices[0];
  const rows = profileShelves(shelves, active);
  const { stats } = profile;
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
    <section className="social-card profile-card" aria-label="Perfil" data-accent={profile.accent}>
      {!editing && profile.banner && <img className="profile-banner" src={profile.banner} alt=""/>}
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
        {stats && <>
          <span><Globe size={16}/> {stats.shelves} {stats.shelves === 1 ? 'estante pública' : 'estantes públicas'}</span>
          <span><BookOpen size={16}/> {stats.works} {stats.works === 1 ? 'obra' : 'obras'}</span>
          <span><Heart size={16}/> {stats.likes} {stats.likes === 1 ? 'curtida' : 'curtidas'}</span>
        </>}
      </div>
      {!editing && <FavoriteWorks favorites={profile.favorites}/>}
      {mine ? editing ? <EditDetails profile={profile} shelves={shelves} done={ok => {
        setEditing(false);
        setSaved(ok);
        if (ok) { reload(); onSaved(); }
      }}/> : <>
        {preview && <p className="field-hint" role="status">Prévia para visitantes que não são seus amigos. Apenas estantes públicas aparecem aqui.</p>}
        <div className="social-controls">
          {!preview && <button className="btn btn-secondary" onClick={() => { setSaved(false); setEditing(true); }}>
            <Palette size={16}/>Personalizar perfil
          </button>}
          <button className="btn btn-secondary" aria-pressed={preview} onClick={() => { setNotice(''); setSaved(false); setPreview(!preview); }}>
            <Eye size={16}/>{preview ? 'Sair da prévia' : 'Ver como visitante'}
          </button>
        </div>
        {saved && <p className="social-success" role="status"><CircleCheck size={16}/>Perfil atualizado.</p>}
      </> : !props.self ? <p className="field-hint">Crie seu perfil em Social para adicionar amigos e interagir.</p> : <ContactActions {...props} relation={relation}/>}
    </section>
    {!editing && <>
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
        {rows.map(row => <ShelfCard key={row.id + '-' + preview} row={row}
          cardRef={row.id === requested ? target : undefined} expandLinks={row.id === requested}
          reload={reload} preview={preview} onNotice={setNotice}/>)}
      </InteractionList>
    </section>
    </>}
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
