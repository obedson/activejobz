import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-6 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <p className="font-medium text-slate-700">Active Jobs Zone — Job Recruitment &amp; Application Platform</p>
        <div className="flex flex-wrap gap-4">
          <Link to="/jobs" className="hover:text-slate-900">Browse jobs</Link>
          <Link to="/billing" className="hover:text-slate-900">Plans &amp; Pricing</Link>
          <Link to="/register" className="hover:text-slate-900">Create account</Link>
        </div>
      </div>
    </footer>
  );
}
