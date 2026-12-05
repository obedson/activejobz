import { cx } from '../lib/utils';

interface MatchRingProps {
  score: number; // 0..1 or 0..100
  label?: string;
  size?: 'sm' | 'md';
}

export default function MatchRing({ score, label = 'AI Match', size = 'md' }: MatchRingProps) {
  const pct = Math.max(0, Math.min(100, Math.round(score <= 1 ? score * 100 : score)));
  const circumference = 2 * Math.PI * 15.5; // ~97.39
  const offset = circumference * (1 - pct / 100);
  const strokeColor =
    pct >= 75 ? 'stroke-tertiary' : pct >= 50 ? 'stroke-primary-container' : 'stroke-outline';
  const labelColor =
    pct >= 75 ? 'text-tertiary' : pct >= 50 ? 'text-primary' : 'text-on-surface-variant';

  return (
    <div className="flex shrink-0 flex-col items-center">
      <div className={cx('relative flex items-center justify-center', size === 'sm' ? 'h-10 w-10' : 'h-12 w-12')}>
        <svg className={cx('-rotate-90', size === 'sm' ? 'h-10 w-10' : 'h-12 w-12')} viewBox="0 0 36 36" aria-hidden="true">
          <circle className="stroke-surface-container-high" cx="18" cy="18" fill="none" r="15.5" strokeWidth="3" />
          <circle
            className={cx(strokeColor, 'transition-all duration-300')}
            cx="18"
            cy="18"
            fill="none"
            r="15.5"
            strokeDasharray={circumference.toFixed(1)}
            strokeDashoffset={offset.toFixed(1)}
            strokeLinecap="round"
            strokeWidth="3"
          />
        </svg>
        <span className={cx('absolute font-semibold text-on-surface tabular-nums', size === 'sm' ? 'text-[11px]' : 'text-xs')}>
          {pct}%
        </span>
      </div>
      {label && <span className={cx('mt-0.5 text-[11px] font-semibold tracking-wide', labelColor)}>{label}</span>}
    </div>
  );
}
