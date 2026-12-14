import { useState } from 'react';
import { Bell, History, Check, CheckCheck, CircleAlert, Heart, Mail, MessageSquare, RefreshCw, Reply, UserPlus } from 'lucide-react';
import { PushPreferences } from './PushPreferences';
import { kindNames, kinds } from './pushApi';
import { SelectDropdown } from '../components/SelectDropdown';
import { AccountAction } from './AccountAction';
import { ModalDialog } from '../components/ModalDialog';
import { labels, type Inbox, type NotificationItem } from './notifications';
import '../styles/notifications.css';

const icons = { friend: UserPlus, invite: Mail, update: RefreshCw, comment: MessageSquare, reply: Reply, reaction: Heart };
const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

type Props = { inbox: Inbox; disabled: boolean; visit: (item: NotificationItem) => void };

export function NotificationCenter({ inbox, disabled, visit }: Props) {
  const [open, setOpen] = useState(false);
  const [preferences, setPreferences] = useState(false);
  const [filter, setFilter] = useState('all');
  const { unread, items, load, saving, mark } = inbox;
  const history = items.filter(item => filter === 'all' || (filter === 'unread' ? !item.read : filter === item.kind));
  return <>
    <AccountAction icon={Bell} label="Notificações" unread={unread} disabled={disabled}
      aria-haspopup="dialog" aria-expanded={open} onClick={() => { setOpen(true); setPreferences(false); setFilter('all'); void load(); }}/>
    <ModalDialog open={open} title="Notificações" onClose={() => setOpen(false)}>
      <div className="inbox-list">
        <nav className="social-tabs" aria-label="Central de notificações">
          <button className="btn" aria-pressed={!preferences} onClick={() => setPreferences(false)}>
            <History size={16}/>Histórico
          </button>
          <button className="btn" aria-pressed={preferences} onClick={() => setPreferences(true)}>
            <Bell size={16}/>Avisos
          </button>
        </nav>
        {preferences ? <PushPreferences extension={inbox.extension}/> : <>
        <SelectDropdown ariaLabel="Filtrar notificações" value={filter} onChange={setFilter} options={[
          { value:'all',label:'Todas as notificações' }, { value:'unread',label:'Não lidas (' + unread + ')' },
          ...kinds.map(kind => ({value:kind,label:kindNames[kind]})),
        ]}/>
        <div className="social-controls">
          <button className="btn btn-secondary" disabled={saving} onClick={() => void load()}>
            <RefreshCw size={16}/>Atualizar
          </button>
          <button className="btn btn-ghost" disabled={!unread || saving} onClick={() => void mark(null)}>
            <CheckCheck size={16}/>Marcar todas como lidas
          </button>
        </div>
        <p className="field-hint">Histórico das últimas 100 notificações disponíveis. O filtro só altera esta lista.</p>
        {inbox.error && <div className="inbox-error" role="alert"><CircleAlert size={16}/> {inbox.error}</div>}
        <p role="status" className="field-hint">{!history.length ? 'Nenhuma notificação neste filtro.' : unread ? 'Não lidas (' + unread + ')' : 'Tudo em dia.'}</p>
        {history.map(item => {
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
        </>}
      </div>
    </ModalDialog>
  </>;
}
