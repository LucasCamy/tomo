import { Star, Tags, X } from 'lucide-react';
import { SelectDropdown } from '../components/SelectDropdown';
import { STATUS_DROPDOWN_OPTIONS } from '../components/ShelfIcons';
import type { ReadingStatus } from '../types/shelf';
import '../styles/readingFields.css';

const stars = [1, 2, 3, 4, 5];
const label = (n: number) => n + (n === 1 ? ' estrela' : ' estrelas');
const ratings = [
  { value: '', label: 'Todas as notas' },
  ...stars.map(n => ({ value: String(n), label: label(n), icon: <Star size={15}/> })),
  { value: '0', label: 'Sem nota' },
];
const statuses = [{ value: 'ALL' as const, label: 'Todos os status' }, ...STATUS_DROPDOWN_OPTIONS];

export function ReadingFields({ rating, tags, onRate, onTags }: {
  rating: number; tags: string; onRate: (n: number) => void; onTags: (tags: string) => void;
}) {
  return <div className="reading-fields">
    <div className="field-group">
      <span className="field-label">Minha avaliação</span>
      <div className="rating-stars" role="group" aria-label="Minha avaliação">
        {stars.map(n => <button key={n} type="button" className="btn btn-ghost"
          aria-label={label(n)} title={label(n)} aria-pressed={rating === n}
          onClick={() => onRate(n === rating ? 0 : n)}>
          <Star aria-hidden="true" size={19} fill={n <= rating ? 'currentColor' : 'none'}/>
        </button>)}
        <button className="btn btn-ghost" type="button" disabled={!rating} aria-label="Limpar avaliação"
          title="Limpar avaliação" onClick={() => onRate(0)}><X size={16}/></button>
      </div>
    </div>
    <div className="field-group">
      <label htmlFor="item-tags" className="field-label">Tags</label>
      <input className="text-input" id="item-tags" value={tags} placeholder="Aventura, Ficção"
        aria-describedby="item-tags-hint" onChange={e => onTags(e.target.value)}/>
      <p id="item-tags-hint" className="field-hint">Até 10 tags de 24 caracteres cada, separadas por vírgulas.</p>
    </div>
  </div>;
}

export function ReadingFilters({ status, onStatus, rating, onRating, tag, tags, onTag, reset }: {
  status: 'ALL' | ReadingStatus; onStatus: (value: 'ALL' | ReadingStatus) => void;
  rating: string; onRating: (value: string) => void;
  tag: string; tags: { value: string; label: string }[]; onTag: (value: string) => void;
  reset: () => void;
}) {
  return <div className="reading-filters" id="reading-filters">
    <SelectDropdown value={status} options={statuses} onChange={onStatus} ariaLabel="Filtrar por status"/>
    <SelectDropdown value={rating} options={ratings} onChange={onRating} ariaLabel="Filtrar por nota"/>
    <SelectDropdown value={tag} options={[{ value: '', label: 'Todas as tags', icon: <Tags size={15}/> }, ...tags]}
      onChange={onTag} ariaLabel="Filtrar por tag"/>
    <button type="button" className="btn btn-secondary" onClick={reset}><X size={16}/>Limpar filtros</button>
  </div>;
}
