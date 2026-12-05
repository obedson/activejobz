import type { ReactNode } from 'react';
import Icon from './Icon';

interface EmptyStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: string;
}

export default function EmptyState({ title, description, action, icon = 'inbox' }: EmptyStateProps) {
  return (
    <div className="card flex flex-col items-center gap-2.5 px-6 py-12 text-center">
      <div
        className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-container text-primary"
        aria-hidden="true"
      >
        <Icon name={icon} className="text-[24px]" />
      </div>
      <h3 className="font-display text-base font-semibold text-on-surface">{title}</h3>
      {description && <p className="max-w-sm text-sm text-on-surface-variant">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
