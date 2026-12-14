import { socialRequest } from './login';
import type { ReportReason } from './adminApi';

export type Topic = { shelf: string; revision: number; item: number | null };
export type Reaction = 'love' | 'like' | 'insightful';
export type Comment = {
  id: string;
  parent: string | null;
  name: string;
  handle: string;
  body: string;
  mine: boolean;
  createdAt: string;
  edited: boolean;
  spoiler: boolean;
  reaction: Reaction | null;
  reactions: Record<Reaction, number>;
};
export type DiscussionData = { enabled: boolean; canPost: boolean; comments: Comment[] };
export type Change =
  | { action: 'add' | 'edit'; target: string | null; body: string; spoiler: boolean }
  | { action: 'react'; target: string; body: Reaction | '' }
  | { action: 'delete'; target: string }
  | { action: 'report'; target: string; body: ReportReason }
  | { action: 'enable' | 'disable' };

export async function getDiscussion(topic: Topic) {
  const data = await socialRequest('discussion_list', topic) as DiscussionData | null;
  if (!data || typeof data.enabled !== 'boolean' || !Array.isArray(data.comments)) {
    throw new Error('Não foi possível abrir a conversa. Atualize a lista de estantes.');
  }
  return data;
}

export async function changeDiscussion(topic: Topic, change: Change) {
  const payload = { ...topic, target: null, body: null, spoiler: false, ...change };
  if (await socialRequest('discussion_action', payload) !== true) {
    throw new Error(change.action === 'report'
      ? 'Comentário indisponível ou denúncia já em análise.'
      : 'A conversa mudou ou está indisponível. Atualize antes de tentar novamente.');
  }
}

export function groupComments(comments: Comment[]) {
  const roots = comments.filter(c => !c.parent);
  const replies = new Map(roots.map(c => [c.id, [] as Comment[]]));
  for (const comment of comments) {
    if (!comment.parent) continue;
    const thread = replies.get(comment.parent);
    if (thread) thread.push(comment);
    else roots.push(comment);
  }
  return roots.map(root => ({ root, replies: replies.get(root.id) ?? [] }));
}
