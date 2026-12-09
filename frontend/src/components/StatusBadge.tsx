import { STATUS_LABELS, STATUS_STYLES, cx } from '../lib/utils';
import type { ApplicationStatus } from '../lib/types';

export default function StatusBadge({ status }: { status: ApplicationStatus | string }) {
  const label = STATUS_LABELS[status as ApplicationStatus] ?? status;
  const style = STATUS_STYLES[status as ApplicationStatus] ?? 'bg-slate-100 text-slate-700';
  return <span className={cx('badge shrink-0 whitespace-nowrap', style)}>{label}</span>;
}