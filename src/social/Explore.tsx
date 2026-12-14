import { InteractionBar, InteractionList } from './Interactions';
import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowRight, BookOpen, CircleAlert, CircleUserRound, Globe, Library,
  RefreshCw, Search, SearchX, Star, Users, X,
} from 'lucide-react';
import { explore, exploreTermError, type ExplorePage, type ExploreSection, type PublicShelf } from './exploreApi';
import { ProfileAvatar } from './ProfileShowcase';
import type { SocialProfile } from './socialApi';
import '../styles/explore.css';

type OpenProfile = (handle: string, shelf?: string) => void;
type Props = { active: boolean; canInteract?: boolean; openProfile: OpenProfile };
type Result = PublicShelf | SocialProfile;
const firstPage = { term: '', page: 0 };

function ResultCard({ item, openProfile }: { item: Result; openProfile: OpenProfile }) {
  const shelf = 'owner' in item ? item : undefined;
  const author = 'owner' in item ? item.owner : item;
  return <article className="social-card explore-result">
    {shelf && <>
      <div className="explore-meta">
        <span className="font-data"><Library size={16}/> {shelf.count} {shelf.count === 1 ? 'link' : 'links'}</span>
        {shelf.featured && <span className="explore-featured"><Star size={15}/> Em destaque</span>}
      </div>
      <h3>{shelf.title}</h3>
    </>}
    <button type="button" className="social-identity social-profile-link"
      aria-label={'Ver perfil de @' + author.handle} onClick={() => openProfile(author.handle)}>
      <ProfileAvatar name={author.name} avatar={author.avatar}/>
      <span><strong>{author.name}</strong><span className="social-handle">@{author.handle}</span></span>
      {!shelf && <ArrowRight size={18}/>}
    </button>
    {shelf && <button type="button" className="btn btn-secondary" aria-label={'Abrir estante ' + shelf.title}
      onClick={() => openProfile(author.handle, shelf.id)}><BookOpen size={16}/>Abrir estante</button>}
    {shelf && <InteractionBar id={shelf.id} title={shelf.title}/>}
  </article>;
}

export function Explore({ active, openProfile, canInteract }: Props) {
  const [section, setSection] = useState<ExploreSection>('shelves');
  const [queries, setQueries] = useState({ shelves: firstPage, people: firstPage });
  const [draft, setDraft] = useState('');
  const [invalid, setInvalid] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<ExplorePage<Result>>();
  const field = useRef<HTMLInputElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const query = queries[section];
  const people = section === 'people';
  const waiting = people && !query.term;
  const busy = !waiting && !result && !error;

  useEffect(() => {
    setResult(undefined);
    setError('');
    if (!active || waiting) return;
    let sequence = 0;
    async function load() {
      const request = ++sequence;
      try {
        if (!navigator.onLine) throw new Error('Conecte-se à internet para explorar o Tomo.');
        const page = await explore(section, query.term, query.page);
        if (sequence !== request) return;
        setResult(page);
        setError('');
      } catch (err) {
        if (sequence !== request) return;
        setResult(undefined);
        setError(err instanceof Error ? err.message : 'Não foi possível consultar o Tomo.');
      }
    }
    void load();
    const refresh = () => { if (!document.hidden || !navigator.onLine) void load(); };
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('online', refresh);
    window.addEventListener('offline', refresh);
    return () => {
      sequence++;
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', refresh);
    };
  }, [active, section, query, waiting]);

  if (!active) return null;

  function switchSection(next: ExploreSection) {
    if (next === section) return;
    setSection(next);
    setDraft(queries[next].term);
    setInvalid('');
    setResult(undefined);
    setError('');
  }

  function run(term: string, page = 0) {
    setInvalid('');
    setError('');
    setResult(undefined);
    setDraft(term);
    setQueries(previous => ({ ...previous, [section]: { term, page } }));
  }

  function paginate(page: number) {
    run(query.term, page);
    status.current?.focus();
  }

  return <section className="explore" aria-label="Explorar">
    <div className="social-card">
      <div className="social-row">
        <h2>Explorar</h2>
        {!waiting && <button className="btn btn-ghost" type="button" disabled={busy}
          onClick={() => run(query.term, query.page)}><RefreshCw size={16}/>Atualizar</button>}
      </div>
      <nav className="social-tabs" aria-label="Pesquisar em">
        <button className="btn" aria-pressed={!people} onClick={() => switchSection('shelves')}>
          <Globe size={16}/>Estantes públicas
        </button>
        <button className="btn" aria-pressed={people} onClick={() => switchSection('people')}>
          <Users size={16}/>Pessoas
        </button>
      </nav>
      <form role="search" onSubmit={event => {
        event.preventDefault();
        const message = exploreTermError(section, draft);
        if (message) {
          setInvalid(message);
          field.current?.focus();
          return;
        }
        run(draft.trim());
      }}>
        <label className="field-label" htmlFor="explore-term">
          {people ? 'Nome ou @usuário' : 'Título da estante, nome ou @usuário'}
        </label>
        <div className="explore-search">
          <input id="explore-term" ref={field} className="text-input" type="search" value={draft}
            maxLength={80} autoComplete="off" autoCapitalize="none" spellCheck={false}
            aria-invalid={!!invalid} aria-describedby="explore-hint"
            onChange={e => { setDraft(e.target.value); setInvalid(''); }}/>
          <button className="btn btn-primary" disabled={busy && draft.trim() === query.term}>
            <Search size={16}/>Buscar
          </button>
          {(draft || query.term) && <button type="button" className="btn btn-ghost"
            onClick={() => { run(''); field.current?.focus(); }}><X size={16}/>Limpar</button>}
        </div>
        {invalid ? <p id="explore-hint" role="alert" className="field-error"><CircleAlert size={16}/> {invalid}</p>
          : <p id="explore-hint" className="field-hint">{people
            ? 'Digite pelo menos dois caracteres para encontrar outras pessoas.'
            : 'Aqui aparecem apenas estantes que outras pessoas publicaram para toda a comunidade.'}</p>}
      </form>
    </div>
    {error && <p className="field-error" role="alert"><CircleAlert size={17}/> {error}</p>}
    <p className="explore-status" ref={status} tabIndex={-1} role="status">
      {busy && <><RefreshCw size={16}/> Buscando…</>}
      {result && (result.items.length
        ? <>{people ? <CircleUserRound size={16}/> : <Library size={16}/>}
          {query.term ? 'Resultados para “' + query.term + '”' : 'Estantes da comunidade'}
          <span className="social-count">{result.items.length}</span></>
        : <><SearchX size={18}/>{query.page ? 'Não há mais resultados nesta página.'
          : query.term ? 'Nenhum resultado para “' + query.term + '”. Tente outro termo.'
            : 'Ainda não há estantes públicas de outras pessoas.'}</>)}
    </p>
    {result && result.items.length > 0 && <div className="explore-grid">
      <InteractionList rows={result.items} canInteract={canInteract}>
        {result.items.map(item => <ResultCard key={'id' in item ? item.id : item.handle} item={item} openProfile={openProfile}/>)}
      </InteractionList>
    </div>}
    {result && (query.page > 0 || result.more) && <nav className="explore-pages" aria-label="Páginas dos resultados">
      <button type="button" className="btn btn-secondary" disabled={!query.page} onClick={() => paginate(query.page - 1)}>
        <ArrowLeft size={16}/>Anterior
      </button>
      <span className="font-data">Página {query.page + 1}</span>
      <button type="button" className="btn btn-secondary" disabled={!result.more} onClick={() => paginate(query.page + 1)}>
        Próxima<ArrowRight size={16}/>
      </button>
    </nav>}
  </section>;
}
