import { AlertCircle, CircleCheck } from 'lucide-react';

export interface Feedback {
  tone: 'success' | 'warning' | 'error';
  message: string;
}

export function SettingsFeedback({ feedback }: { feedback: Feedback | null }) {
  if (!feedback) return null;
  const { tone, message } = feedback;
  const Icon = tone === 'success' ? CircleCheck : AlertCircle;
  return (
    <div className={tone === 'error' ? 'field-error' : 'sync-alert sync-alert--' + tone}
      role={tone === 'error' ? 'alert' : 'status'}>
      <div className="sync-alert-head">
        <Icon size={16} aria-hidden="true" />
        <span>{message}</span>
      </div>
    </div>
  );
}
