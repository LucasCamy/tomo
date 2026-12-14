import type { ComponentPropsWithoutRef } from 'react';
import type { LucideIcon } from 'lucide-react';

type Props = ComponentPropsWithoutRef<'button'> & {
  icon: LucideIcon;
  label: string;
  unread?: number;
};

export function AccountAction({ icon: Icon, label, unread = 0, ...props }: Props) {
  const name = unread ? label + ' (' + unread + ' não lidas)' : label;
  return <button type="button" className="btn btn-secondary account-action"
    aria-label={name} title={label} {...props}>
    <Icon size={20} aria-hidden="true"/>
    {unread > 0 && <span className="inbox-count" aria-hidden="true">{unread > 99 ? '99+' : unread}</span>}
  </button>;
}
