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
    <nav className="flex items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 sm:px-6" aria-label="Pagination">
      <p className="text-sm text-slate-500">
        Page {meta.page} of {meta.totalPages} - {meta.total} result{meta.total === 1 ? '' : 's'}
      </p>
      <div className="flex items-center gap-1">
        <button
          type="button"
          className="btn-secondary px-3 py-1.5"
          disabled={meta.page <= 1}
          onClick={() => onPageChange(meta.page - 1)}
        >
          Previous
        </button>
        {pageWindow(meta.page, meta.totalPages).map((page) => (
          <button
            key={page}
            type="button"
            className={cx(
              'rounded-md px-3 py-1.5 text-sm font-medium',
              page === meta.page ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100',
            )}
            onClick={() => onPageChange(page)}
          >
            {page}
          </button>
        ))}
        <button
          type="button"
          className="btn-secondary px-3 py-1.5"
          disabled={meta.page >= meta.totalPages}
          onClick={() => onPageChange(meta.page + 1)}
        >
          Next
        </button>
      </div>
    </nav>
  );
}