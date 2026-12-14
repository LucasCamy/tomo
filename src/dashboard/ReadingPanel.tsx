import { useMemo, useState } from 'react';
import { BookOpen, CalendarDays, CheckSquare, ChevronDown, ChevronLeft, ChevronRight, History, Star } from 'lucide-react';
import type { SavedLinkItem } from '../types/shelf';
import '../styles/reading-panel.css';

type ReadingProps = {
  items: readonly SavedLinkItem[];
  onOpen: (item: SavedLinkItem) => void;
};

const locale = 'pt-BR';
const monthLabel = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' });
const dateLabel = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short' });
const pageSize = 6;

function lastProgress(item: SavedLinkItem) {
  return Date.parse(item.readingHistory?.[0]?.at ?? item.updatedAt);
}

export function ReadingPanel({ items, onOpen }: ReadingProps) {
  const [expanded, setExpanded] = useState(false);
  const recent = useMemo(() => items.filter(item => item.status === 'reading')
    .sort((a, b) => lastProgress(b) - lastProgress(a)).slice(0, 3), [items]);
  if (!items.length) return null;
  return (
    <section className="reading-panel" aria-label="Minhas leituras">
      <div className="reading-bar">
        {recent.length > 0 && (
          <div className="reading-resume">
            <div className="reading-caption"><BookOpen size={17} aria-hidden />Continuar lendo</div>
            <div className="reading-books">
              {recent.map(item => (
                <button type="button" key={item.id} title={item.title} onClick={() => onOpen(item)}>
                  <strong>{item.title}</strong>
                  <span className="font-data">{item.progressLabel || item.domain}</span>
                </button>
              ))}
            </div>
          </div>
        )}
        <button type="button" className="btn btn-ghost reading-toggle" aria-expanded={expanded}
          title="Histórico e estatísticas" aria-label="Histórico e estatísticas" onClick={() => setExpanded(!expanded)}>
          <History size={17} aria-hidden /><span>Histórico</span><ChevronDown size={16} aria-hidden />
        </button>
      </div>
      {expanded && <ReadingJournal items={items} onOpen={onOpen} />}
    </section>
  );
}

function shiftMonth(date: Date, delta: number) {
  return new Date(date.getFullYear(), date.getMonth() + delta, 1);
}

export function summarizeMonth(items: ReadingProps['items'], month: Date) {
  const start = shiftMonth(month, 0);
  const end = shiftMonth(month, 1);
  const days = new Map<number, number>();
  let totalStars = 0, ratings = 0, reading = 0, completed = 0;
  const entries = items.flatMap(item => {
    if (item.rating) {
      totalStars += item.rating;
      ratings++;
    }
    if (item.status === 'reading') reading++;
    if (item.status === 'completed') completed++;
    return (item.readingHistory ?? []).flatMap(({ at, progress }) => {
      const date = new Date(at);
      if (!(date >= start && date < end)) return [];
      const day = date.getDate();
      days.set(day, (days.get(day) ?? 0) + 1);
      return [{ item, date, progress }];
    });
  }).sort((a, b) => b.date.getTime() - a.date.getTime());
  const average = ratings ? (totalStars / ratings).toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : null;
  return { days, entries, average, reading, completed };
}

export function ReadingJournal({ items, onOpen }: ReadingProps) {
  const [month, setMonth] = useState(() => shiftMonth(new Date(), 0));
  const summary = useMemo(() => summarizeMonth(items, month), [items, month]);
  const [day, setDay] = useState<number | null>(null);
  const [limit, setLimit] = useState(pageSize);
  const entries = day === null ? summary.entries : summary.entries.filter(entry => entry.date.getDate() === day);
  const dates = Array.from({ length: new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate() },
    (_, index) => new Date(month.getFullYear(), month.getMonth(), index + 1));
  function selectDay(next: number | null) {
    setDay(next);
    setLimit(pageSize);
  }
  function navigate(delta: number) {
    setMonth(shiftMonth(month, delta));
    selectDay(null);
  }
  return (
    <div className="reading-journal">
      <div className="reading-stats">
        <span><BookOpen size={16} aria-hidden />Lendo <b className="font-data">{summary.reading}</b></span>
        <span><CheckSquare size={16} aria-hidden />Concluídos <b className="font-data">{summary.completed}</b></span>
        <span><Star size={16} aria-hidden />Média <b className="font-data">{summary.average ?? 'Sem notas'}</b></span>
      </div>
      <div className="reading-calendar">
        <div className="reading-month">
          <button type="button" className="btn btn-ghost btn-icon" aria-label="Mês anterior" onClick={() => navigate(-1)}>
            <ChevronLeft size={18} aria-hidden />
          </button>
          <strong aria-live="polite">{monthLabel.format(month)}</strong>
          <button type="button" className="btn btn-ghost btn-icon" aria-label="Próximo mês"
            disabled={month >= shiftMonth(new Date(), 0)} onClick={() => navigate(1)}>
            <ChevronRight size={18} aria-hidden />
          </button>
        </div>
        <div className="reading-days" role="group" aria-label="Dias de leitura">
          {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map(label => <span key={label}>{label}</span>)}
          {dates.map(date => {
            const number = date.getDate();
            const count = summary.days.get(number);
            const style = number === 1 ? { gridColumnStart: month.getDay() + 1 } : undefined;
            if (!count) return <span className="font-data" key={number} style={style}>{number}</span>;
            const label = date.toLocaleDateString(locale, { dateStyle: 'long' }) + ' · ' + count +
              (count === 1 ? ' registro' : ' registros');
            return (
              <button key={number} type="button" className="btn btn-icon font-data" style={style}
                aria-pressed={day === number} aria-label={label} title={label}
                onClick={() => selectDay(day === number ? null : number)}>
                <small>{weekday.format(date)}</small>{number}
              </button>
            );
          })}
        </div>
      </div>
      <div className="reading-log">
        <div className="reading-caption" aria-live="polite">
          <CalendarDays size={17} aria-hidden />
          {day ? 'Dia ' + day : summary.days.size + (summary.days.size === 1 ? ' dia ativo' : ' dias ativos')}
          {' · '}{entries.length}{entries.length === 1 ? ' registro' : ' registros'}
        </div>
        {!entries.length && <p>Sem registros neste mês. Atualize o progresso de uma obra para registrar sua leitura.</p>}
        {entries.slice(0, limit).map(({ item, date, progress }, index) => (
          <button type="button" key={index} onClick={() => onOpen(item)} title={'Abrir link atual de ' + item.title}>
            <strong>{item.title}</strong>
            <time className="font-data" dateTime={date.toISOString()}>{dateLabel.format(date)}</time>
            <span className="font-data">{progress}</span>
          </button>
        ))}
        {entries.length > limit && <button type="button" className="btn btn-ghost"
          onClick={() => setLimit(limit + pageSize)}>Ver mais registros</button>}
      </div>
    </div>
  );
}
