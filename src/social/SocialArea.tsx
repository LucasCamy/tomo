import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  ArrowLeft, Ban, BookOpen, Check, CircleAlert, CircleCheck, Flag, LockKeyhole,
  CircleUserRound, Compass, Newspaper, LogOut, Palette, Pencil, RefreshCw, Send, ShieldCheck, Trash2, UserMinus, UserPlus, Users, X,
} from 'lucide-react';
import { ModalDialog } from '../components/ModalDialog';
import { deleteSocialAccount, signOut, snapshot, subscribe } from './login';
import { SocialEntry } from './SocialEntry';
import { NotificationCenter } from './NotificationCenter';
import type { Inbox, NotificationItem } from './notifications';
import { Feed } from './Feed';
import { Explore } from './Explore';
import { ProfileAvatar } from './ProfileShowcase';
import { MoreActions } from './MoreActions';
import { ProfileView } from './ProfileView';
import { Shelves, type ShelfGroup } from './Shelves';
import {
  changeFriendship, cleanHandle, getSocialState, saveProfile, validHandle,
  type SocialAction, type SocialProfile, type SocialState,
} from './socialApi';

type Props = { initialProfile?: string; onShare: (handle: string, reload?: () => void) => void; inbox: Inbox; extension: boolean; onBack: () => void };
const AdminPanel = lazy(() => import('./AdminPanel'));
const ReportDialog = lazy(() => import('./AdminReportDialog'));
const tabs = [
  ['friends', 'Amigos', Users],
  ['requests', 'Pedidos', UserPlus],
  ['shelves', 'Estantes', BookOpen],
  ['feed', 'Feed', Newspaper],
  ['explore', 'Explorar', Compass],
  ['blocked', 'Bloqueios', Ban],
] as const;
type Tab = typeof tabs[number][0];

const actions = {
  request: [Send, 'Enviar pedido', 'Pedido enviado.'],
  accept: [Check, 'Aceitar', 'Amizade confirmada.'],
  decline: [X, 'Recusar', 'Pedido recusado.'],
  cancel: [X, 'Cancelar pedido', 'Pedido cancelado.'],
  remove: [UserMinus, 'Remover', 'Amizade removida.'],
  block: [Ban, 'Bloquear', 'Usuário bloqueado.'],
  unblock: [ShieldCheck, 'Desbloquear', 'Usuário desbloqueado.'],
} as const;
const warnings = {
  block: 'A amizade e os pedidos serão encerrados. Os dois perderão acesso às estantes compartilhadas entre vocês. Cópias já salvas continuarão disponíveis.',
  remove: 'O acesso exclusivo para amigos será encerrado. Convites diretos continuarão válidos até serem revogados em Estantes.',
  unblock: 'Vocês poderão enviar novos pedidos de amizade. A amizade e os acessos anteriores não serão restaurados.',
  decline: 'O pedido será removido. Vocês poderão enviar um novo pedido depois.',
  cancel: 'O pedido deixará de aparecer para essa pessoa.',
};
type Confirmation = { action: keyof typeof warnings; handle: string };
const handleHint = 'Use de 3 a 24 letras de a a z, números ou sublinhado (_).';

function SignInPanel({ extension }: Pick<Props, 'extension'>) {
  const { error } = useSyncExternalStore(subscribe, snapshot);
  return <section className="social-card social-intro">
    <span className="social-avatar"><Users size={28} /></span>
    <h2>Compartilhe suas estantes com amigos</h2>
    <p>Crie um perfil, adicione amigos pelo @usuário e escolha quem pode ver cada publicação.</p>
    <SocialEntry extension={extension} />
    {error && <p className="field-error" role="alert"><CircleAlert size={16} />{error}</p>}
    <p className="field-hint"><LockKeyhole size={15} /> Na primeira entrada, o Tomo cria sua conta social com seu e-mail verificado e perfil do Google. O login é opcional e independente da sincronização com o Drive.</p>
    <a href="https://tomo.cloudlane.com.br/privacidade.html" target="_blank" rel="noreferrer">Política de privacidade</a>
  </section>;
}

function DeleteAccountDialog({ email, close }: { email: string; close: () => void }) {
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function remove() {
    if (busy || confirmation !== 'EXCLUIR') return;
    setBusy(true);
    setError('');
    try {
      await deleteSocialAccount(confirmation);
    } catch {
      setError('Não foi possível confirmar a exclusão. Atualize a área Social para conferir sua conta.');
      setConfirmation('');
      setBusy(false);
    }
  }

  return <ModalDialog open title="Excluir conta social?" onClose={() => { if (!busy) close(); }}
    footer={<>
      <button type="button" className="btn btn-secondary" disabled={busy} onClick={close}>Cancelar</button>
      <button type="button" className="btn btn-danger" disabled={busy || confirmation !== 'EXCLUIR'} onClick={() => void remove()}>
        <Trash2 size={16} />{busy ? 'Excluindo…' : 'Excluir definitivamente'}
      </button>
    </>}>
    <div className="social-delete">
      <p className="field-error"><CircleAlert size={17} />A exclusão da conta social de {email} é permanente.</p>
      <p>Você perderá seu perfil, amizades, bloqueios, convites e acesso às coleções recebidas. Suas publicações deixarão de aparecer para os leitores.</p>
      <p>Sua estante local, arquivos JSON, conta Google e Drive serão mantidos. Outros leitores também manterão as cópias que já salvaram.</p>
      <label className="field-group">
        <span className="field-label">Digite EXCLUIR para confirmar</span>
        <input className="text-input" value={confirmation} onChange={e => setConfirmation(e.target.value)}
          autoComplete="off" autoCapitalize="characters" spellCheck={false} disabled={busy} />
      </label>
      {error && <p role="alert" className="field-error"><CircleAlert size={16} />{error}</p>}
    </div>
  </ModalDialog>;
}

function Community({ email, inbox, onShare, initialProfile }: Pick<Props, 'inbox' | 'onShare' | 'initialProfile'> & { email: string }) {
  const [viewing, setViewing] = useState<{ handle: string; customize?: boolean; shelf?: string; visibility?: 'public' | 'friends' } | undefined>(initialProfile ? {handle:initialProfile} : undefined);
  const [shelfGroup, setShelfGroup] = useState<ShelfGroup>('mine');
  const [destination, setDestination] = useState<NotificationItem>();
  const [state, setState] = useState<SocialState>();
  const [managing, setManaging] = useState(false);
  const [report, setReport] = useState<string>();
  const canManage = state?.admin === true;
  const [tab, setTab] = useState<Tab>('friends');
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [recipient, setRecipient] = useState('');
  const [confirmation, setConfirmation] = useState<Confirmation>();
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const serial = useRef(0);
  const profile = state?.profile;
  const showForm = editing || (profile === null && tab === 'friends');

  async function refresh(quiet = false) {
    const id = ++serial.current;
    if (!quiet) {
      setLoading(true);
      setError('');
    }
    try {
      const next = await getSocialState();
      if (id === serial.current) setState(next);
    } catch (err) {
      if (id === serial.current && !quiet) setError((err as Error).message);
    } finally {
      if (id === serial.current) setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
    return () => { serial.current++; };
  }, []);

  useEffect(() => {
    if (!profile || viewing || busy || loading || showForm || confirmation || error || report !== undefined || managing) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh(true);
    }, 30000);
    return () => window.clearInterval(timer);
  }, [!!profile, viewing, busy, loading, showForm, confirmation, error, report, managing]);

  function switchTab(next: Tab) {
    setViewing(undefined);
    setDestination(undefined);
    setTab(next);
    setEditing(false);
    setRecipient('');
    setNotice('');
    setError('');
  }

  async function mutate(save: () => Promise<void>, message: string, next: Tab) {
    if (busy || loading) return;
    serial.current++;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await save();
      switchTab(next);
      setNotice(message);
      await refresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function act(action: SocialAction, handle: string) {
    setConfirmation(undefined);
    const next = action === 'request' ? 'requests' : action === 'accept' ? 'friends' : tab;
    void mutate(() => changeFriendship(handle, action), actions[action][2], next);
  }

  function choose(action: SocialAction, handle: string) {
    if (action === 'request' || action === 'accept') act(action, handle);
    else setConfirmation({ action, handle });
  }

  function openProfile(handle: string, shelf?: string, visibility?: 'public' | 'friends') {
    if (!validHandle.test(handle)) return setError(handleHint);
    setError('');
    setNotice('');
    setViewing({ handle, shelf, visibility });
  }

  function list(heading: string, people: SocialProfile[], options: SocialAction[], empty: string) {
    return <section className="social-card">
      <h2>{heading} <span className="social-count">{people.length}</span></h2>
      {!people.length && <p className="social-empty">{empty}</p>}
      {people.map(person => <article key={person.handle} className="social-row" aria-label={'@' + person.handle}>
        <button type="button" className="social-identity social-profile-link" disabled={busy || tab === 'blocked'}
          aria-label={(tab === 'blocked' ? 'Bloqueado @' : 'Ver perfil de @') + person.handle} onClick={() => openProfile(person.handle)}>
          <ProfileAvatar name={person.name} avatar={person.avatar} />
          <span><strong>{person.name}</strong><span className="social-handle">@{person.handle}</span></span>
        </button>
        <div className="social-controls">
          {tab === 'friends' && <button className="btn btn-secondary" disabled={busy}
            onClick={() => openProfile(person.handle)}><CircleUserRound size={16} />Ver perfil</button>}
          {options.filter(action => action !== 'block').map(action => {
            const [Icon, label] = actions[action];
            return <button key={action} disabled={busy || loading} aria-label={label + ' @' + person.handle}
              className={'btn ' + (action === 'accept' ? 'btn-primary' : 'btn-secondary')}
              onClick={() => choose(action, person.handle)}><Icon size={16} />{label}</button>;
          })}
          {tab !== 'friends' && <MoreActions label={'@' + person.handle}>
            {options.includes('block') && <button className="is-danger" disabled={busy || loading}
              onClick={() => choose('block',person.handle)}><Ban/>Bloquear</button>}
            <button disabled={busy || loading}
            aria-label={'Denunciar @' + person.handle} onClick={() => setReport(person.handle)}>
            <Flag size={16} />Denunciar
            </button>
          </MoreActions>}
        </div>
      </article>)}
    </section>;
  }

  if (managing && canManage) {
    return <Suspense fallback={<p role="status">Carregando painel…</p>}>
      <AdminPanel onClose={() => { setManaging(false); void refresh(); }} />
    </Suspense>;
  }

  const blocking = tab === 'blocked';
  return <>
    {viewing ? <>
      {error && <p role="alert" className="field-error"><CircleAlert size={17} />{error}</p>}
      {notice && <p role="status" className="social-success"><CircleCheck size={17} />{notice}</p>}
      <ProfileView key={viewing.handle} handle={viewing.handle} self={profile?.handle ?? ''}
        origin={tab} customize={viewing.customize} focusVisibility={viewing.visibility} focusShelf={viewing.shelf}
        onBack={() => { setViewing(undefined); setNotice(''); setError(''); }}
        onAction={choose} onReport={setReport} onShare={onShare} onSaved={() => void refresh(true)} />
    </> : <>
    <section className="social-card social-row social-account" aria-label="Minha conta">
      <button type="button" className="social-identity social-profile-link" disabled={!profile || busy || editing}
        aria-label={profile ? 'Abrir meu perfil' : email} onClick={() => profile && openProfile(profile.handle)}>
        <ProfileAvatar name={profile?.name || email} avatar={profile?.avatar} />
        <div>
          <strong>{profile?.name || 'Minha conta'}</strong>
          {profile && <div className="social-handle">@{profile.handle}</div>}
          <div className="field-hint">{email}</div>
        </div>
      </button>
      <div className="account-actions" role="group" aria-label="Ações da conta">
        <NotificationCenter inbox={inbox} disabled={busy || editing} visit={item => {
          if (item.public && item.handle && item.shelf) {
            openProfile(item.handle, item.shelf, 'public');
            return;
          }
          switchTab(item.kind === 'friend' ? 'requests' : 'shelves');
          setDestination(item);
          void refresh(true);
        }} />
        <MoreActions label="minha conta">
          {profile && <button disabled={busy || editing} onClick={() => openProfile(profile.handle)}>
            <CircleUserRound/>Meu perfil</button>}
          {profile && <button disabled={busy} aria-expanded={editing}
            onClick={() => { switchTab(tab); setEditing(!editing); }}>
            {editing ? <X/> : <Pencil/>}{editing ? 'Fechar edição' : 'Editar perfil'}</button>}
          {canManage && <button disabled={busy || editing} onClick={() => { switchTab('friends'); setManaging(true); }}>
            <ShieldCheck/>Administração</button>}
          <button disabled={busy} onClick={() => void signOut()}><LogOut/>Sair do Social</button>
        </MoreActions>
      </div>
    </section>
    <nav className="social-tabs community-tabs" aria-label="Área social">
      {tabs.map(([key, label, Icon]) => {
        if (!profile && key !== 'friends' && key !== 'shelves' && key !== 'explore' && key !== 'feed') return null;
        const count = key === 'requests' ? state?.incoming.length : 0;
        return <button key={key} className="btn" aria-pressed={tab === key} disabled={busy}
          onClick={() => { switchTab(key); if (!state && !loading) void refresh(); }}>
          <Icon size={17} />{!profile && key === 'friends' ? 'Meu perfil' : label}
          {!!count && <span className="social-count">{count}</span>}
        </button>;
      })}
    </nav>
    {notice && <p role="status" className="social-success"><CircleCheck size={17} />{notice}</p>}
    {error && <p role="alert" className="field-error"><CircleAlert size={17} />{error}</p>}
    {!state && loading && <p role="status">Carregando perfil…</p>}
    {(!state || (tab !== 'shelves' && tab !== 'explore' && tab !== 'feed' && !showForm)) && <div className="social-toolbar">
      <h2>{tab === 'requests' ? 'Pedidos de amizade' : blocking ? 'Bloqueios' : 'Amizades'}</h2>
      <button className="btn btn-ghost" disabled={busy || loading} onClick={() => { setNotice(''); void refresh(); }}>
        <RefreshCw size={16} />{loading ? 'Atualizando…' : 'Atualizar'}
      </button>
    </div>}
    {showForm && <form className="social-card" onSubmit={event => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      const handle = cleanHandle(String(fields.get('handle')));
      const name = String(fields.get('name')).trim();
      if (!name || !validHandle.test(handle)) {
        setError(!name ? 'Informe seu nome.' : handleHint);
        return;
      }
      void mutate(() => saveProfile(handle, name), profile ? 'Perfil atualizado.' : 'Perfil criado.', tab);
    }}>
      <h2>{profile ? 'Editar perfil' : 'Crie seu perfil para adicionar amigos'}</h2>
      <p className="field-hint">Pessoas conectadas ao Tomo podem buscar seu nome ou @usuário e ver seu avatar, biografia e total de amigos. Seu e-mail e seus links locais ficam privados.</p>
      {profile && <div className="social-controls">
        <button type="button" className="btn btn-secondary" disabled={busy || loading} onClick={event => {
          const fields = new FormData(event.currentTarget.form!);
          if (fields.get('name') !== profile.name || fields.get('handle') !== profile.handle) {
            setError('Salve ou cancele as alterações de nome e usuário antes de personalizar o perfil.');
            return;
          }
          setError('');
          setEditing(false);
          setViewing({handle: profile.handle, customize:true});
        }}>
          <Palette size={16}/>Personalizar perfil
        </button>
        <span className="field-hint">Foto, banner, cor, biografia, obras favoritas e estatísticas</span>
      </div>}
      <div className="social-fields">
        <label className="field-label">Nome de exibição
          <input className="text-input" name="name" defaultValue={profile?.name} maxLength={50} required />
        </label>
        <label className="field-label">Usuário
          <input className="text-input" name="handle" defaultValue={profile?.handle} placeholder="@usuario"
            autoCapitalize="none" autoComplete="off" spellCheck={false} required aria-describedby="social-hint" />
          <span className="field-hint" id="social-hint">{handleHint}</span>
        </label>
      </div>
      <div className="social-controls">
        <button className="btn btn-primary" disabled={busy || loading}><Check size={17} />{profile ? 'Salvar alterações' : 'Criar perfil'}</button>
        {editing && <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => switchTab(tab)}>Cancelar</button>}
      </div>
    </form>}
    {showForm && <section className="social-card social-row">
      <p className="field-hint">Você pode excluir sua conta social e continuar usando sua estante local.</p>
      <button type="button" className="btn btn-danger" disabled={busy || loading} onClick={() => setDeleting(true)}>
        <Trash2 size={16} />Excluir conta social
      </button>
    </section>}
    {deleting && <DeleteAccountDialog email={email} close={() => setDeleting(false)} />}
    {tab === 'shelves' && !editing && <div className="social-card"><Shelves group={shelfGroup} choose={setShelfGroup} active={!viewing} canInteract={!!profile}
      openProfile={openProfile} key={destination?.id} focusShelf={destination?.shelf ?? undefined}
      focusItem={destination && ['comment','reply','reaction'].includes(destination.kind) ? destination.item : undefined} /></div>}
    {profile && state && !showForm && <>
      {(tab === 'friends' || blocking) && <form className="social-card" onSubmit={event => {
        event.preventDefault();
        const target = cleanHandle(recipient);
        setNotice('');
        if (!validHandle.test(target)) return setError(handleHint);
        if (target === profile.handle) return setError('Informe o @usuário de outra pessoa.');
        setError('');
        choose(blocking ? 'block' : 'request', target);
      }}>
        <label className="field-label" htmlFor="social-target">{blocking ? 'Bloquear por usuário' : 'Buscar perfil ou adicionar amigo'}</label>
        <div className="social-target">
          <input id="social-target" className="text-input" placeholder="@usuario" autoComplete="off" autoCapitalize="none" spellCheck={false}
            required value={recipient} disabled={busy} onChange={e => setRecipient(e.target.value)} />
          {!blocking && <button type="button" className="btn btn-secondary" disabled={busy}
            onClick={() => openProfile(cleanHandle(recipient))}><CircleUserRound size={17} />Ver perfil</button>}
          <button className={blocking ? 'btn btn-danger' : 'btn btn-primary'} disabled={busy || loading}>
            {blocking ? <Ban size={17} /> : <UserPlus size={17} />}{blocking ? 'Bloquear' : 'Enviar pedido'}
          </button>
        </div>
      </form>}
      {tab === 'friends' && list('Meus amigos', state.friends, [], 'Quando alguém aceitar seu pedido, vocês poderão compartilhar estantes pelo @usuário.')}
      {tab === 'requests' && <>
        {list('Recebidos', state.incoming, ['accept', 'decline', 'block'], 'Nenhum pedido recebido.')}
        {list('Enviados', state.outgoing, ['cancel', 'block'], 'Nenhum pedido enviado em espera.')}
      </>}
      {blocking && list('Usuários bloqueados', state.blocked, ['unblock'], 'Você não bloqueou ninguém.')}
      {blocking && <button className="btn btn-secondary" disabled={busy || loading}
        onClick={() => setReport('')}><Flag size={16} />Denunciar por @usuário</button>}
    </>}
    </>}
    {tab === 'feed' && <Feed active={!viewing && !showForm} canInteract={!!profile} openProfile={openProfile}/>}
    {tab === 'explore' && <Explore active={!viewing && !showForm} canInteract={!!profile} openProfile={openProfile}/>}
    {profile && report !== undefined && <Suspense fallback={<p role="status">Carregando…</p>}>
      <ReportDialog handle={report} self={profile.handle} close={sent => {
        setReport(undefined);
        if (sent) {
          setError('');
          setNotice('Denúncia enviada para análise.');
        }
      }} />
    </Suspense>}
    {confirmation && <ModalDialog open title={actions[confirmation.action][1] + ' @' + confirmation.handle + '?'}
      onClose={() => setConfirmation(undefined)} footer={<>
        <button className="btn btn-secondary" onClick={() => setConfirmation(undefined)}>Voltar</button>
        <button className={confirmation.action === 'unblock' ? 'btn btn-primary' : 'btn btn-danger'}
          onClick={() => act(confirmation.action, confirmation.handle)}>{actions[confirmation.action][1]}</button>
      </>}>
      <p>{warnings[confirmation.action]}</p>
    </ModalDialog>}
  </>;
}

export function SocialArea({ onShare, inbox, extension, onBack, initialProfile }: Props) {
  const { email } = useSyncExternalStore(subscribe, snapshot);
  return <main className="shelf-main social-area">
    <header className="shelf-top-sticky">
      <div className="shelf-header">
        <div className="shelf-heading"><h1>Tomo Social</h1></div>
        <button className="btn btn-secondary" onClick={onBack}><ArrowLeft size={17} />Estante</button>
      </div>
    </header>
    <div className="shelf-content">
      {email ? <Community initialProfile={initialProfile} onShare={onShare} inbox={inbox} key={email} email={email} /> : <SignInPanel extension={extension} />}
    </div>
  </main>;
}
