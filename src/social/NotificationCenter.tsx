import { useState } from 'react';
import { Bell, BellOff, Check, CheckCheck, CircleAlert, Heart, Mail, MessageSquare, RefreshCw, Reply, UserPlus } from 'lucide-react';
import { ModalDialog } from '../components/ModalDialog';
import { labels, type Inbox, type NotificationItem } from './notifications';
import '../styles/notifications.css';

const icons = { friend: UserPlus, invite: Mail, update: RefreshCw, comment: MessageSquare, reply: Reply, reaction: Heart };
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

type Props = { inbox: Inbox; disabled: boolean; visit: (item: NotificationItem) => void };

export function NotificationCenter({ inbox, disabled, visit }: Props) {
  const [open, setOpen] = useState(false);
  const { unread, items, load, saving, mark, desktop } = inbox;
  return <>
    <button className="btn btn-secondary" disabled={disabled} aria-haspopup="dialog"
      onClick={() => { setOpen(true); void load(); }}>
      <Bell size={16} />Notificações{unread > 0 && <span className="inbox-count">{unread}</span>}
    </button>
    <ModalDialog open={open} title="Notificações" onClose={() => setOpen(false)}>
      <div className="inbox-list">
        <div className="social-controls">
          <button className="btn btn-secondary" disabled={saving} onClick={() => void load()}>
            <RefreshCw size={16}/>Atualizar
          </button>
          <button className="btn btn-ghost" disabled={!unread || saving} onClick={() => void mark(null)}>
            <CheckCheck size={16}/>Marcar todas como lidas
          </button>
        </div>
        {inbox.extension && <div>
          <button className="btn btn-secondary" aria-pressed={desktop} onClick={() => void inbox.toggleDesktop()}>
            {desktop ? <BellOff size={16}/> : <Bell size={16}/>}
            {desktop ? 'Desativar avisos do Chrome' : 'Ativar avisos do Chrome'}
          </button>
          <p className="field-hint">Só nesta sessão, enquanto a aba do Tomo estiver aberta. Os avisos não mostram conteúdo privado.</p>
        </div>}
        {inbox.error && <div className="inbox-error" role="alert"><CircleAlert size={16}/> {inbox.error}</div>}
        <p role="status" className="field-hint">{!items.length ? 'Nenhuma notificação.' : unread ? 'Não lidas (' + unread + ')' : 'Tudo em dia.'}</p>
        {items.map(item => {
          const Icon = icons[item.kind];
          const title = (item.handle ? '@' + item.handle : 'Alguém') + ' ' + labels[item.kind];
          return <div key={item.id} className="inbox-row" data-read={item.read}>
            <button className="inbox-open" disabled={saving} onClick={() => {
              if (!item.read) void mark(item.id);
              setOpen(false);
              visit(item);
            }}>
              <Icon size={18}/>
              <span>{title}<small>{item.read ? 'Lida' : 'Nova'} · {date.format(new Date(item.createdAt))}</small></span>
            </button>
            {!item.read && <button className="btn btn-ghost" disabled={saving} aria-label={'Marcar como lida. ' + title}
              title="Marcar como lida" onClick={() => void mark(item.id)}><Check size={18}/></button>}
          </div>;
        })}
      </div>
    </ModalDialog>
  </>;
}
