import type { ReactNode } from 'react';
import { cx } from '../lib/utils';

const styles: Record<string, string> = {
  info: 'border-slate-200 bg-slate-50 text-slate-700',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  error: 'border-rose-200 bg-rose-50 text-rose-800',
  warning: 'border-amber-200 bg-amber-50 text-amber-800',
};

export default function Alert({
  variant = 'info',
  children,
}: {
  variant?: keyof typeof styles;
  children: ReactNode;
}) {
  return (
    <div className={cx('rounded-lg border px-4 py-3 text-sm', styles[variant])} role="alert">
      {children}
    </div>
  );
}