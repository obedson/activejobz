import { useEffect } from 'react';

export function usePageTitle(title?: string): void {
  useEffect(() => {
    document.title = title
      ? `${title} — Active Jobz`
      : 'Active Jobz — Job Recruitment & Application Platform';
  }, [title]);
}
