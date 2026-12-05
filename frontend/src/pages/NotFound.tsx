import { Link } from 'react-router-dom';
import { usePageTitle } from '../lib/useTitle';

export default function NotFound() {
  usePageTitle('Page not found');
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center">
      <p className="badge bg-primary-fixed px-3 py-1 text-xs font-bold uppercase tracking-wide text-on-primary-fixed">404</p>
      <h1 className="mt-3 font-display text-3xl font-bold text-on-surface">Page not found</h1>
      <p className="mt-3 text-sm text-on-surface-variant">
        The page you are looking for does not exist or may have been moved.
      </p>
      <Link to="/" className="btn-primary mt-6">Back to home</Link>
    </div>
  );
}
