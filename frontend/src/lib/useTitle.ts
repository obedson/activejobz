import { useEffect } from 'react';

export function usePageTitle(title?: string): void {
  useEffect(() => {
    document.title = title
      ? `${title} — ActiveJobz`
      : 'ActiveJobz — Job Recruitment & Application Platform';
  }, [title]);
}
