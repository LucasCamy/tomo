import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import '../styles/discussion.css';

export function DiscussionBody({ body, spoiler }: { body: string; spoiler?: boolean }) {
  const [revealed, setRevealed] = useState(false);
  return <>
    {spoiler && <button className="btn btn-secondary btn-sm" aria-expanded={revealed}
      onClick={() => setRevealed(!revealed)}>
      {revealed ? <><EyeOff size={15} /> Ocultar spoiler</> : <><Eye size={15} /> Mostrar spoiler</>}
    </button>}
    {(!spoiler || revealed) && <p className="discussion-body" dir="auto">{body}</p>}
  </>;
}
