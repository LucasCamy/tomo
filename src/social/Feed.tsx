import { InteractionBar, InteractionList } from './Interactions';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowRight, Bell, Bookmark, BookOpen, CircleAlert, Globe, Library, LibraryBig, PencilLine,
  RefreshCw, Sparkles, Star, Users, UsersRound,
} from 'lucide-react';
import { feedSections, loadFeed, type FeedItem, type FeedPage, type FeedSection } from './feedApi';
import { ProfileAvatar } from './ProfileShowcase';
import '../styles/feed.css';

export type FeedProps = {
  fixed?: 'following' | 'favorites';
  active: boolean;
  canInteract?: boolean;
  openProfile: (handle: string, shelf?: string, visibility?: FeedItem['visibility']) => void;
};
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

export function FeedCard({ item, visit }: { item: FeedItem; visit: (shelf: boolean) => void }) {
  const { owner, count, visibility, activity, occurredAt } = item;
  const updated = activity === 'updated';
  return <article className="social-card feed-entry" data-shelf={item.id}>
    <div className="social-row">
      <button className="social-identity social-profile-link" type="button" data-visit="profile"
        aria-label={'Ver perfil de @' + owner.handle} onClick={() => visit(false)}>
        <ProfileAvatar name={owner.name} avatar={owner.avatar}/>
        <span><strong>{owner.name}</strong><span className="social-handle">@{owner.handle}</span></span>
      </button>
      <div className="feed-meta">
        <span className={updated ? 'feed-updated' : 'feed-published'}>
          {updated ? <PencilLine size={15}/> : <LibraryBig size={15}/>}
          {updated ? 'Atualizou' : 'Publicou'}
        </span>
        {occurredAt && <time dateTime={occurredAt}>{date.format(new Date(occurredAt))}</time>}
      </div>
    </div>
    <div className="feed-shelf">
      <div>
        <h3>{item.title}</h3>
        <div className="feed-meta">
          <span><Library size={15}/>{count} {count === 1 ? 'link' : 'links'}</span>
          {visibility === 'public' ? <span><Globe size={15}/>Pública</span> : <span><UsersRound size={15}/>Para amigos</span>}
          {item.featured && <span className="feed-highlight"><Star size={15}/>Destaque do autor</span>}
        </div>
      </div>
      <button type="button" data-visit="shelf" className="btn btn-secondary"
        aria-label={'Abrir estante ' + item.title} onClick={() => visit(true)}>
        <BookOpen size={16}/>Abrir estante
      </button>
    </div>
    {visibility === 'public' && <InteractionBar id={item.id} title={item.title}/>}
  </article>;
}

const sections = {
  friends: [Users, 'Amigos', 'Atividades dos seus amigos. Cada estante aparece uma vez, com a atualização mais recente.',
    'Ainda não há publicações de amigos. Encontre pessoas em Explorar ou veja as recomendações.'],
  following: [Bell, 'Seguindo', 'Siga uma estante pública para receber avisos quando o autor adicionar obras.',
    'Você ainda não segue estantes públicas disponíveis. Toque em Seguir em uma publicação.'],
  favorites: [Bookmark, 'Favoritas', 'Seu atalho para estantes públicas. Só você vê esta lista. Para guardar os links, salve uma cópia.',
    'Nenhuma favorita disponível. Toque em Favoritar em uma estante pública.'],
  recommended: [Sparkles, 'Recomendações', 'Estantes públicas sugeridas com base em interações sociais, destaques e novidades. Sua biblioteca local fica de fora.',
    'Ainda não há estantes públicas de outras pessoas.'],
} as const;

export function Feed({ active, openProfile, canInteract, fixed }: FeedProps) {
  const [section, setSection] = useState<FeedSection>(fixed ?? 'friends');
  const [pages, setPages] = useState({ friends: 0, following: 0, favorites: 0, recommended: 0 });
  const [result, setResult] = useState<FeedPage>();
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const location = useRef<{ id: string; link: 'profile' | 'shelf' } | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const feed = useRef<HTMLElement>(null);
  const page = pages[section];
  const [, , description, empty] = sections[section];
  const loading = !result && !error;

  useEffect(() => {
    setResult(undefined);
    setError('');
    if (!active) return;
    let serial = 0;
    async function refresh() {
      const request = ++serial;
      try {
        if (!navigator.onLine) throw new Error('Conecte-se à internet para consultar o feed.');
        const next = await loadFeed(section, page);
        if (serial !== request) return;
        setResult(next);
        setError('');
      } catch (err) {
        if (serial !== request) return;
        setResult(undefined);
        setError(err instanceof Error ? err.message : 'Falha ao consultar o feed.');
      }
    }
    void refresh();
    const check = () => { if (!document.hidden || !navigator.onLine) void refresh(); };
    const timer = window.setInterval(check, 30000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('offline', check);
    window.addEventListener('online', check);
    return () => {
      serial++;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('offline', check);
      window.removeEventListener('online', check);
    };
  }, [active, section, page, revision]);

  // Ao voltar, aguarde a nova consulta antes de focar a origem da navegação.
  useEffect(() => {
    if (!active || loading || !location.current) return;
    const { id, link } = location.current;
    const button = feed.current?.querySelector<HTMLButtonElement>(`[data-shelf="${id}"] [data-visit="${link}"]`);
    const origin = button ?? heading.current;
    location.current = null;
    origin?.focus({ preventScroll: true });
    origin?.scrollIntoView({ block: 'center' });
  }, [active, loading]);

  if (!active) return null;

  function navigate(next: FeedSection, index: number) {
    if (next === section && index === page) return;
    setError('');
    setResult(undefined);
    setSection(next);
    setPages(previous => ({ ...previous, [next]: index }));
    if (next !== section) return;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: 'start' });
  }

  return <section className="social-feed" aria-label={fixed ? sections[fixed][1] : 'Feed'} ref={feed}>
    <div className="social-card">
      <div className="social-row">
        <h2 ref={heading} tabIndex={-1}>{fixed ? sections[fixed][1] : 'Feed'}</h2>
        <button type="button" className="btn btn-ghost" disabled={loading}
          onClick={() => setRevision(previous => previous + 1)}><RefreshCw size={16}/>Atualizar</button>
      </div>
      {!fixed && <nav className="social-tabs feed-tabs" aria-label="Conteúdo do feed">
        {feedSections.map(key => {
          const [Icon, label] = sections[key];
          return <button key={key} type="button" className="btn" aria-pressed={key === section}
            onClick={() => navigate(key, pages[key])}>
            <Icon size={16}/>{label}
          </button>;
        })}
      </nav>}
      <p className="social-empty">{!canInteract && (section === 'following' || section === 'favorites')
        ? 'Crie seu perfil na área Social para seguir e favoritar estantes.' : description}</p>
    </div>
    {error && <p className="field-error" role="alert"><CircleAlert size={16}/> {error}</p>}
    {loading && <p role="status" className="feed-message"><RefreshCw size={16}/>Carregando feed…</p>}
    {result && !result.items.length && <p role="status" className="feed-message">
      <BookOpen size={20}/>{page ? 'Não há mais estantes nesta página.' : empty}
    </p>}
    <InteractionList rows={result?.items} canInteract={canInteract} onChange={row => {
      if ((section === 'following' && !row.following) || (section === 'favorites' && !row.favorited)) {
        setRevision(previous => previous + 1);
      }
    }}>
      {result?.items.map(item => <FeedCard key={item.id} item={item} visit={shelf => {
        location.current = { id: item.id, link: shelf ? 'shelf' : 'profile' };
        if (shelf) openProfile(item.owner.handle, item.id, item.visibility);
        else openProfile(item.owner.handle);
      }}/>)}
    </InteractionList>
    {(page > 0 || result?.more) && <nav className="feed-pages" aria-label="Páginas do feed">
      <button type="button" className="btn btn-secondary" disabled={!page || loading} onClick={() => navigate(section, page - 1)}>
        <ArrowLeft size={16}/>Anterior
      </button>
      <span className="font-data">Página {page + 1}</span>
      <button type="button" className="btn btn-secondary" disabled={!result?.more} onClick={() => navigate(section, page + 1)}>
        Próxima<ArrowRight size={16}/>
      </button>
    </nav>}
  </section>;
}
