import type { PageMeta } from '../lib/types';
import { cx } from '../lib/utils';

interface PaginationProps {
  meta: PageMeta;
  onPageChange: (page: number) => void;
}

function pageWindow(current: number, total: number): number[] {
  const windowSize = 5;
  let start = Math.max(1, current - Math.floor(windowSize / 2));
  const end = Math.min(total, start + windowSize - 1);
  start = Math.max(1, end - windowSize + 1);
  const pages: number[] = [];
  for (let page = start; page <= end; page += 1) pages.push(page);
  return pages;
}

export default function Pagination({ meta, onPageChange }: PaginationProps) {
  if (meta.total <= meta.limit) return null;

  return (
    <nav
      className="flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant/80 px-4 py-3 sm:px-6"
      aria-label="Pagination"
    >
      <p className="text-sm text-on-surface-variant tabular-nums">
        Page {meta.page} of {meta.totalPages} · {meta.total} result{meta.total === 1 ? '' : 's'}
      </p>
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          className="btn-secondary px-3 py-1.5 text-xs"
          disabled={meta.page <= 1}
          onClick={() => onPageChange(meta.page - 1)}
        >
          Previous
        </button>
        {pageWindow(meta.page, meta.totalPages).map((page) => (
          <button
            key={page}
            type="button"
            aria-current={page === meta.page ? 'page' : undefined}
            className={cx(
              'rounded-lg px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container',
              page === meta.page
                ? 'bg-primary-container text-on-primary'
                : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface',
            )}
            onClick={() => onPageChange(page)}
          >
            {page}
          </button>
        ))}
        <button
          type="button"
          className="btn-secondary px-3 py-1.5 text-xs"
          disabled={meta.page >= meta.totalPages}
          onClick={() => onPageChange(meta.page + 1)}
        >
          Next
        </button>
      </div>
    </nav>
  );
}
