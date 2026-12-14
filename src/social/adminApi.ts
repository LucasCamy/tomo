import { socialRequest } from './login';

export const reasons = {
  spam: 'Spam ou convites insistentes',
  abuse: 'Assédio ou abuso',
  inappropriate: 'Conteúdo impróprio',
  other: 'Outro motivo',
} as const;

export type ReportReason = keyof typeof reasons;
export type AdminAction = 'suspend' | 'resume' | 'resolve' | 'remove_comment';

export type Account = {
  id: string;
  handle: string | null;
  name: string | null;
  lastLogin: string | null;
  suspended: boolean;
  self: boolean;
  shelves: number;
};
type Report = {
  commentId?: string | null;
  commentBody?: string | null;
  commentSpoiler?: boolean;
  id: string;
  target: string;
  reporter: string;
  handle: string | null;
  reason: ReportReason;
  createdAt: string;
  self: boolean;
  suspended: boolean;
};
type AuditEntry = {
  action: AdminAction;
  handle: string | null;
  createdAt: string;
};
export type Dashboard = {
  stats: { users: number; active7d: number; suspended: number; shelves: number; bytes: number; openReports: number };
  total: number;
  users: Account[];
  reports: Report[];
  audit: AuditEntry[];
};

export const pageSize = 20;

export async function getDashboard(search: string, page: number) {
  const data = await socialRequest('admin_dashboard', { search, page }) as Dashboard | null;
  if (!data?.stats || !Number.isInteger(data.total) || !Array.isArray(data.users) ||
    !Array.isArray(data.reports) || !Array.isArray(data.audit)) {
    throw new Error('Não foi possível ler o painel. Atualize para tentar novamente.');
  }
  return data;
}

export async function moderate(action: AdminAction, target: string) {
  if (await socialRequest('admin_action', { action, target }) !== true) {
    throw new Error('O registro pode ter mudado. Atualize o painel antes de repetir a ação.');
  }
}

export async function reportProfile(handle: string, reason: ReportReason) {
  if (await socialRequest('social_report', { handle, reason }) !== true) {
    throw new Error('Confira o @usuário. A conta pode estar indisponível ou já ter uma denúncia sua em análise.');
  }
}
