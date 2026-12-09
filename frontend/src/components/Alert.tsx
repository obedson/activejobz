import type { ReactNode } from 'react';
import { cx } from '../lib/utils';
import Icon from './Icon';

const styles: Record<string, { box: string; icon: string }> = {
  info: {
    box: 'border-primary-fixed bg-surface-container-low text-on-surface',
    icon: 'info',
  },
  success: {
    box: 'border-tertiary-fixed bg-tertiary-fixed/25 text-on-tertiary-fixed',
    icon: 'check_circle',
  },
  error: {
    box: 'border-error/30 bg-error-container text-on-error-container',
    icon: 'error',
  },
  warning: {
    box: 'border-amber-200 bg-amber-50 text-amber-900',
    icon: 'warning',
  },
};

export default function Alert({
  variant = 'info',
  children,
}: {
  variant?: keyof typeof styles;
  children: ReactNode;
}) {
  const theme = styles[variant] ?? styles.info;
  return (
    <div className={cx('flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm', theme.box)} role="alert">
      <Icon name={theme.icon} className="mt-0.5 shrink-0 text-[18px]" filled />
      <div className="min-w-0 flex-1 break-words">{children}</div>
    </div>
  );
}
