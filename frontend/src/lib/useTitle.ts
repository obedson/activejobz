import { useEffect } from 'react';

export function usePageTitle(title?: string): void {
  useEffect(() => {
    document.title = title
      ? `${title} — Active Jobs Zone`
      : 'Active Jobs Zone — Job Recruitment & Application Platform';
  }, [title]);
}
