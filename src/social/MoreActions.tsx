import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Ellipsis } from 'lucide-react';

export function MoreActions({label, children}: {label:string; children:ReactNode}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open,setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    function dismiss(event: Event) {
      if (event.target !== panel.current) panel.current?.hidePopover();
    }
    window.addEventListener('resize',dismiss);
    document.addEventListener('scroll',dismiss,true);
    return () => {
      window.removeEventListener('resize',dismiss);
      document.removeEventListener('scroll',dismiss,true);
    };
  }, [open]);

  function place() {
    const box = panel.current!;
    const anchor = trigger.current!.getBoundingClientRect();
    const below = innerHeight - anchor.bottom;
    const above = anchor.top;
    const up = below < box.scrollHeight + 18 && above > below;
    box.style.maxHeight = Math.max(80, (up ? above : below) - 18) + 'px';
    box.style.left = Math.max(10, Math.min(innerWidth - 10, anchor.right) - box.offsetWidth) + 'px';
    box.style.top = (up ? above - box.offsetHeight - 6 : anchor.bottom + 6) + 'px';
  }
  return <>
    <button type="button" className="btn btn-icon btn-secondary" ref={trigger} popoverTarget={id}
      title="Mais ações" aria-label={'Mais ações de ' + label}><Ellipsis size={19}/></button>
    <div popover="auto" ref={panel} id={id} className="social-more" role="group" aria-label={label}
      onToggle={event => {
        setOpen(event.newState === 'open');
        if (event.newState === 'open') {
          place();
          panel.current?.querySelector<HTMLButtonElement>('button:enabled')?.focus({preventScroll:true});
        }
      }}
      onBlur={event => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) event.currentTarget.hidePopover();
      }}
      onClick={event => {
        if ((event.target as Element).closest('button')) {
          event.currentTarget.hidePopover();
          trigger.current?.focus({preventScroll:true});
        }
      }}>{children}</div>
  </>;
}
