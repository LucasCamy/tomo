import { useEffect, useRef, useState } from 'react';
import {
  Activity, ArrowLeft, Ban, BookOpen, Check, ChevronLeft, ChevronRight, CircleAlert,
  CircleCheck, Database, Flag, History, RefreshCw, Search, ShieldCheck, Trash2, Users,
} from 'lucide-react';
import { ModalDialog } from '../components/ModalDialog';
import { DiscussionBody } from './DiscussionBody';
import { cleanHandle } from './socialApi';
import { getDashboard, moderate, pageSize, reasons, type AdminAction, type Dashboard } from './adminApi';
import '../styles/admin.css';

const sections = [
  ['accounts', 'Contas', Users],
  ['reports', 'Denúncias', Flag],
  ['history', 'Histórico', History],
] as const;
const actions = {
  remove_comment: {
    title: 'Remover comentário', event: 'Comentário removido', Icon: Trash2,
    detail: 'A denúncia será resolvida e o comentário será apagado para todos. As respostas serão preservadas.',
  },
  suspend: {
    title: 'Suspender', event: 'Conta suspensa', Icon: Ban,
    detail: 'As sessões sociais da conta serão encerradas. O acesso ao Social ficará suspenso até a reativação. A estante local e o Drive serão preservados.',
  },
  resume: {
    title: 'Reativar', event: 'Conta reativada', Icon: ShieldCheck,
    detail: 'A pessoa poderá voltar a entrar no Tomo Social pelo Google.',
  },
  resolve: {
    title: 'Resolver', event: 'Denúncia resolvida', Icon: Check,
    detail: 'A denúncia sairá da fila de análise. O acesso da pessoa ao Tomo Social continuará como está.',
  },
} as const;
type Decision = { action: AdminAction; target: string; subject: string };
type Query = { search: string; page: number };
const initialQuery = { search: '', page: 1 };
const dates = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

function storage(bytes: number) {
  const unit = bytes >= 1048576 ? 2 : bytes >= 1024 ? 1 : 0;
  return (bytes / 1024 ** unit).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' ' + ['B', 'KiB', 'MiB'][unit];
}

function Metrics({ stats }: Pick<Dashboard, 'stats'>) {
  const metrics = [
    ['Contas', stats.users, Users],
    ['Entraram nos últimos 7 dias', stats.active7d, Activity],
    ['Suspensas', stats.suspended, Ban],
    ['Estantes publicadas', stats.shelves, BookOpen],
    ['Espaço dos links publicados', storage(stats.bytes), Database],
    ['Denúncias abertas', stats.openReports, Flag],
  ] as const;
  return <dl className="admin-metrics">
    {metrics.map(([label, value, Icon]) => <div key={label}>
      <dt><Icon size={16} />{label}</dt>
      <dd>{value.toLocaleString('pt-BR')}</dd>
    </div>)}
  </dl>;
}

function AccessButton({ id, subject, self, suspended, decide }: {
  id: string; subject: string; self: boolean; suspended: boolean; decide: (decision: Decision) => void;
}) {
  if (self) return <span className="social-success"><ShieldCheck size={16} />Sua conta</span>;
  const action = suspended ? 'resume' : 'suspend';
  const { title, Icon } = actions[action];
  return <button className={suspended ? 'btn btn-secondary' : 'btn btn-danger'} aria-label={title + ' ' + subject}
    onClick={() => decide({ action, target: id, subject })}><Icon size={16} />{title}</button>;
}

function Accounts({ data, query, load, decide }: {
  data: Dashboard; query: Query; load: (query: Query) => void; decide: (decision: Decision) => void;
}) {
  const [term, setTerm] = useState(query.search);
  const pages = Math.max(1, Math.ceil(data.total / pageSize));
  return <>
    <form role="search" className="social-target" onSubmit={event => {
      event.preventDefault();
      load({ search: cleanHandle(term).slice(0, 24), page: 1 });
    }}>
      <input className="text-input" type="search" placeholder="Buscar por @usuário" aria-label="Buscar por usuário"
        spellCheck={false} autoCapitalize="none" autoComplete="off" value={term} maxLength={25}
        onChange={event => setTerm(event.target.value)} />
      <button className="btn btn-primary"><Search size={16} />Buscar</button>
      {query.search && <button type="button" className="btn btn-secondary" onClick={() => {
        setTerm(''); load(initialQuery);
      }}>Limpar</button>}
    </form>
    <p className="field-hint">{data.total === 1 ? '1 conta' : data.total + ' contas'}{query.search && ' para “' + query.search + '”'}</p>
    {data.users.map(user => {
      const subject = user.handle ? '@' + user.handle : 'Conta ' + user.id.slice(0, 8);
      return <article className="social-row" key={user.id}>
        <div>
          <strong>{user.name || 'Sem perfil'}</strong> <span className="social-handle">{subject}</span>
          <p className="field-hint">{user.lastLogin ? 'Última entrada em ' + dates.format(new Date(user.lastLogin)) : 'Sem entrada registrada'}
            {' · '}{user.shelves === 1 ? '1 estante' : user.shelves + ' estantes'}</p>
        </div>
        <div className="social-controls">
          {user.suspended && <span className="admin-suspended"><Ban size={15} />Suspensa</span>}
          <AccessButton {...user} subject={subject} decide={decide} />
        </div>
      </article>;
    })}
    {!data.users.length && <p className="social-empty">Nenhuma conta encontrada.</p>}
    {(pages > 1 || query.page > 1) && <nav className="social-controls" aria-label="Páginas de contas">
      <button className="btn btn-secondary" disabled={query.page <= 1}
        onClick={() => load({ ...query, page: query.page - 1 })}><ChevronLeft size={16} />Anterior</button>
      <span className="field-hint">Página {query.page} de {pages}</span>
      <button className="btn btn-secondary" disabled={query.page >= pages}
        onClick={() => load({ ...query, page: query.page + 1 })}>Próxima<ChevronRight size={16} /></button>
    </nav>}
  </>;
}

function Reports({ reports, decide }: Pick<Dashboard, 'reports'> & { decide: (decision: Decision) => void }) {
  if (!reports.length) return <p className="social-empty">Nenhuma denúncia em aberto.</p>;
  return <>
    <p className="field-hint">Até 50 denúncias pendentes. Resolver uma denúncia mantém o acesso atual da conta.</p>
    {reports.map(report => {
      const subject = report.handle ? '@' + report.handle : 'Conta ' + report.target.slice(0, 8);
      return <article className="social-row" key={report.id}>
        <div>
          <strong>{subject}</strong> · {reasons[report.reason]}
          {report.commentBody && <DiscussionBody key={report.commentBody} body={report.commentBody} spoiler={report.commentSpoiler} />}
          <p className="field-hint">Enviada por @{report.reporter} em {dates.format(new Date(report.createdAt))}</p>
        </div>
        <div className="social-controls">
          <AccessButton id={report.target} subject={subject} suspended={report.suspended} self={report.self} decide={decide} />
          {report.commentId && report.commentBody && <button className="btn btn-danger" onClick={() => decide({
            action: 'remove_comment', target: report.id, subject: 'de ' + subject,
          })}><Trash2 size={16} />Remover comentário</button>}
          <button className="btn btn-secondary" onClick={() => decide({
            action: 'resolve', target: report.id, subject: 'denúncia sobre ' + subject,
          })}><Check size={16} />Resolver</button>
        </div>
      </article>;
    })}
  </>;
}

function AuditLog({ audit }: Pick<Dashboard, 'audit'>) {
  if (!audit.length) return <p className="social-empty">Nenhuma ação administrativa registrada.</p>;
  return <>
    <p className="field-hint">Últimas 20 ações administrativas</p>
    {audit.map((item, index) => {
      const { Icon, event } = actions[item.action];
      return <div key={index} className="social-row">
        <strong><Icon size={16} /> {event}{item.handle && ' · @' + item.handle}</strong>
        <time className="field-hint" dateTime={item.createdAt}>{dates.format(new Date(item.createdAt))}</time>
      </div>;
    })}
  </>;
}

export default function AdminPanel({ onClose }: { onClose: () => void }) {
  const [section, setSection] = useState<typeof sections[number][0]>('accounts');
  const [query, setQuery] = useState(initialQuery);
  const [data, setData] = useState<Dashboard>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [decision, setDecision] = useState<Decision>();
  const serial = useRef(0);

  async function load(next: Query, change?: Decision) {
    const request = ++serial.current;
    setDecision(undefined);
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (change) {
        await moderate(change.action, change.target);
        if (request !== serial.current) return;
        setNotice(actions[change.action].event + '.');
      }
      const result = await getDashboard(next.search, next.page);
      if (request === serial.current) {
        setData(result);
        setQuery(next);
      }
    } catch (err) {
      if (request === serial.current) {
        setData(undefined);
        setError((err as Error).message);
      }
    } finally {
      if (request === serial.current) setBusy(false);
    }
  }

  useEffect(() => {
    void load(initialQuery);
    return () => { serial.current++; };
  }, []);

  return <>
    <div className="social-toolbar">
      <h2><ShieldCheck size={21} /> Administração</h2>
      <div className="social-controls">
        <button className="btn btn-ghost" disabled={busy} onClick={() => void load(query)}>
          <RefreshCw size={16} />{busy ? 'Atualizando…' : 'Atualizar'}
        </button>
        <button className="btn btn-secondary" onClick={onClose}><ArrowLeft size={16} />Voltar ao Social</button>
      </div>
    </div>
    {error && <p className="field-error" role="alert"><CircleAlert size={16} />{error}</p>}
    {notice && <p className="social-success" role="status"><CircleCheck size={16} />{notice}</p>}
    {data && <>
      <Metrics stats={data.stats} />
      <nav className="social-tabs admin-tabs" aria-label="Administração">
        {sections.map(([key, label, Icon]) => <button key={key} className="btn" disabled={busy}
          aria-pressed={section === key} onClick={() => { setSection(key); setNotice(''); }}>
          <Icon size={17} />{label}
          {key === 'reports' && data.stats.openReports > 0 && <span className="social-count">{data.stats.openReports}</span>}
        </button>)}
      </nav>
      <fieldset className="social-card admin-body" disabled={busy} aria-busy={busy}>
        {section === 'accounts' && <Accounts data={data} query={query} load={load} decide={setDecision} />}
        {section === 'reports' && <Reports reports={data.reports} decide={setDecision} />}
        {section === 'history' && <AuditLog audit={data.audit} />}
      </fieldset>
    </>}
    {decision && <ModalDialog open title={actions[decision.action].title + ' ' + decision.subject + '?'}
      onClose={() => setDecision(undefined)} footer={<>
        <button className="btn btn-secondary" onClick={() => setDecision(undefined)}>Cancelar</button>
        <button className={decision.action === 'suspend' || decision.action === 'remove_comment' ? 'btn btn-danger' : 'btn btn-primary'}
          onClick={() => void load(query, decision)}>{actions[decision.action].title}</button>
      </>}>
      <p>{actions[decision.action].detail}</p>
    </ModalDialog>}
  </>;
}
