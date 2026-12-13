import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="mt-auto border-t border-outline-variant bg-surface-container-low">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-6 text-sm text-on-surface-variant sm:px-6 md:flex-row lg:px-8">
        <p className="text-xs font-medium text-on-surface-variant">
          Active Jobz (AJZ) — Job Recruitment &amp; Application Platform
        </p>
        <nav aria-label="Footer Navigation" className="flex flex-wrap items-center justify-center gap-6">
          <Link to="/jobs" className="text-xs font-semibold text-on-surface-variant transition-colors hover:text-primary">
            Browse Jobs
          </Link>
          <Link to="/billing" className="text-xs font-semibold text-on-surface-variant transition-colors hover:text-primary">
            Plans &amp; Pricing
          </Link>
          <Link to="/docs" className="text-xs font-semibold text-on-surface-variant transition-colors hover:text-primary">
            Documentation
          </Link>
          <Link to="/register?role=employer" className="text-xs font-semibold text-on-surface-variant transition-colors hover:text-primary">
            Employers
          </Link>
          <Link to="/register" className="text-xs font-semibold text-on-surface-variant transition-colors hover:text-primary">
            Create account
          </Link>
        </nav>
      </div>
    </footer>
  );
}
