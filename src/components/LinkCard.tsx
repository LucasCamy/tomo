import { useState } from 'react';
import {
  Copy,
  ExternalLink,
  Globe,
  Pencil,
  Pin,
  RefreshCw,
  Star,
  Sparkles,
  Tags,
  Trash2,
} from 'lucide-react';
import type { SavedLinkItem } from '../types/shelf';
import { extractNumericProgress } from '../lib/progress';
import { canDisplayShelfImage } from '../lib/chromeBridge';
import { StatusBadge } from './ShelfIcons';

interface LinkCardProps {
  item: SavedLinkItem;
  tabName?: string;
  showTabBadge: boolean;
  onOpenLink: (item: SavedLinkItem) => void;
  onStepProgress: (item: SavedLinkItem, delta: number) => void;
  onCycleStatus: (item: SavedLinkItem) => void;
  onTogglePin: (item: SavedLinkItem) => void;
  onEdit: (item: SavedLinkItem) => void;
}

type CardActions = {
  onCopy: (item: SavedLinkItem) => void;
  onDelete?: never;
  onQuickUpdateStop?: never;
} | {
  onCopy?: never;
  onDelete: (item: SavedLinkItem) => void;
  onQuickUpdateStop: (item: SavedLinkItem) => void;
};

function formatUpdatedRelative(isoDate: string): string {
  const timestamp = Date.parse(isoDate);
  if (Number.isNaN(timestamp)) return 'Recente';

  const diffMs = Date.now() - timestamp;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 2) return 'Agora';
  if (diffMin < 60) return `ha ${diffMin} min`;

  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `ha ${diffHours} h`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'ha 1 dia';
  if (diffDays < 30) return `ha ${diffDays} dias`;

  return new Date(timestamp).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
  });
}

function buildMonogram(title: string): string {
  const words = title
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);
  if (words.length === 0) return 'TM';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function LinkCard({
  item,
  tabName,
  showTabBadge,
  onOpenLink,
  onStepProgress,
  onCycleStatus,
  onTogglePin,
  onQuickUpdateStop,
  onEdit,
  onDelete,
  onCopy,
}: LinkCardProps & CardActions) {
  const shared = Boolean(onCopy);
  const [brokenSource, setBrokenSource] = useState<string>();
  const [faviconBroken, setFaviconBroken] = useState(false);

  const hasValidCover = brokenSource !== item.coverImage && canDisplayShelfImage(item.coverImage);
  const hasFavicon = !faviconBroken && canDisplayShelfImage(item.faviconUrl);
  const numericProgress = extractNumericProgress(item.progressLabel);
  const canDecrement = numericProgress === null || numericProgress > 0;

  return (
    <article className={`link-card ${item.pinned ? 'is-pinned' : ''}`}>
      <div className="card-cover-wrap">
        {hasValidCover ? (
          <img
            src={item.coverImage}
            alt={`Capa de ${item.title}`}
            className="card-cover-img"
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setBrokenSource(item.coverImage)}
          />
        ) : (
          <div className="card-cover-fallback" aria-hidden="true">
            <span className="fallback-monogram">{buildMonogram(item.title)}</span>
            <span className="fallback-domain">{item.domain}</span>
          </div>
        )}

        <div className="card-top-badges">
          <StatusBadge
            status={item.status}
            itemTitle={item.title}
            onClick={() => onCycleStatus(item)}
          />
          <button
            type="button"
            className={`pin-btn ${item.pinned ? 'is-pinned' : ''}`}
            onClick={() => onTogglePin(item)}
            aria-label={item.pinned ? `Desafixar ${item.title}` : `Fixar ${item.title} no topo`}
            aria-pressed={item.pinned}
            title={item.pinned ? 'Fixado no topo' : 'Fixar no topo'}
          >
            <Pin size={15} aria-hidden="true" />
          </button>
        </div>

        {item.progressLabel ? (
          <div className="card-progress-bar">
            <div className="progress-pill-group">
              {numericProgress !== null ? (
                <button
                  type="button"
                  className="progress-step-btn progress-step-btn--prev"
                  disabled={!canDecrement}
                  onClick={() => onStepProgress(item, -1)}
                  aria-label={`Voltar progresso de ${item.title} em 1`}
                  title="Voltar -1 capitulo"
                >
                  -1
                </button>
              ) : null}
              <span className="progress-pill-label">{item.progressLabel}</span>
              <button
                type="button"
                className="progress-step-btn"
                onClick={() => onStepProgress(item, 1)}
                aria-label={`Avancar progresso de ${item.title} em 1`}
                title="Avancar +1 capitulo"
              >
                +1
              </button>
            </div>
          </div>
        ) : null}
      </div>

      <div className="card-content-col">
        <div className="card-body">
          <div className="card-domain-row">
            <span className="domain-chip">
              {hasFavicon ? (
                <img
                  src={item.faviconUrl}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  onError={() => setFaviconBroken(true)}
                />
              ) : (
                <Globe size={13} aria-hidden="true" />
              )}
              <span>{item.domain}</span>
            </span>
            <span className="font-data">{item.updatedAt ? formatUpdatedRelative(item.updatedAt) : 'Sem registro'}</span>
          </div>

          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="card-title-link"
            onClick={(event) => {
              event.preventDefault();
              onOpenLink(item);
            }}
          >
            {item.title}
          </a>

          {(item.rating || item.tags?.length) ? (
            <div className="card-metadata">
              {item.rating ? <span aria-label={`Nota ${item.rating} de 5`}>
                <Star size={14} fill="currentColor" aria-hidden="true"/>{item.rating}/5
              </span> : null}
              {item.tags?.length ? <span title={item.tags.join(', ')}>
                <Tags size={14} aria-hidden="true"/><span>{item.tags.join(' · ')}</span>
              </span> : null}
            </div>
          ) : null}

          {item.notes ? <p className="card-notes">{item.notes}</p> : null}

          {showTabBadge && tabName ? (
            <span className="card-tab-pill">{shared && <Sparkles size={13}/>} {tabName}</span>
          ) : null}
        </div>

        <div className="card-footer">
          <button
            type="button"
            className="btn btn-primary btn-open"
            onClick={() => onOpenLink(item)}
          >
            <ExternalLink size={15} aria-hidden="true" />
            <span>{item.progressLabel ? 'Continuar' : 'Abrir site'}</span>
          </button>

          {onQuickUpdateStop && <button
            type="button"
            className="btn btn-card-tool"
            onClick={() => onQuickUpdateStop(item)}
            aria-label={`Atualizar capitulo ou link de ${item.title}`}
            title="Atualizar parada (capitulo e link)"
          >
            <RefreshCw size={16} aria-hidden="true" />
          </button>}

          <button
            type="button"
            className="btn btn-card-tool"
            onClick={() => onEdit(item)}
            aria-label={shared ? 'Minha leitura de ' + item.title : `Editar ${item.title}`}
            title={shared ? 'Minha leitura' : 'Editar detalhes'}
          >
            <Pencil size={16} aria-hidden="true" />
          </button>

          <button
            type="button"
            className={shared ? 'btn btn-card-tool' : 'btn btn-card-tool btn-card-tool--danger'}
            onClick={() => (onCopy ?? onDelete)(item)}
            aria-label={shared ? 'Salvar na minha estante ' + item.title : `Remover ${item.title}`}
            title={shared ? 'Salvar na minha estante' : 'Remover da estante'}
          >
            {shared ? <Copy size={16}/> : <Trash2 size={16} aria-hidden="true" />}
          </button>
        </div>
      </div>
    </article>
  );
}
