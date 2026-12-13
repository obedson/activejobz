import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { cx, getInitials } from '../lib/utils';
import Icon from './Icon';

interface NavItem {
  to: string;
  label: string;
  icon: string;
  end?: boolean;
}

const SEEKER_WORKSPACE_LINKS: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: 'space_dashboard', end: true },
  { to: '/jobs', label: 'Find Jobs', icon: 'work' },
  { to: '/discover', label: 'AI Job Search', icon: 'auto_awesome' },
  { to: '/saved-jobs', label: 'Saved Jobs', icon: 'bookmark' },
];

const SEEKER_CAREER_LINKS: NavItem[] = [
  { to: '/applications', label: 'Applications', icon: 'assignment_turned_in' },
  { to: '/profile', label: 'My Profile', icon: 'person' },
  { to: '/documents', label: 'Documents', icon: 'folder_open' },
  { to: '/billing', label: 'Plans & Billing', icon: 'workspace_premium' },
];

const EMPLOYER_WORKSPACE_LINKS: NavItem[] = [
  { to: '/employer', label: 'Dashboard', icon: 'space_dashboard', end: true },
  { to: '/employer/jobs', label: 'My Jobs', icon: 'work_history', end: true },
  { to: '/employer/jobs/new', label: 'Post a Job', icon: 'add_circle' },
  { to: '/employer/company', label: 'Company Profile', icon: 'apartment' },
];

const EMPLOYER_MARKET_LINKS: NavItem[] = [
  { to: '/jobs', label: 'Browse Jobs', icon: 'search' },
];

const publicLinkClass = ({ isActive }: { isActive: boolean }) =>
  cx(
    'whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
    isActive
      ? 'bg-primary-fixed text-on-primary-fixed font-semibold'
      : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface',
  );

const sidebarLinkClass = ({ isActive }: { isActive: boolean }) =>
  cx(
    'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150',
    isActive
      ? 'bg-primary-fixed text-on-primary-fixed font-semibold'
      : 'text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface',
  );

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const handleLogout = () => {
    logout();
    setOpen(false);
    navigate('/');
  };

  if (!user) {
    return (
      <header className="sticky top-0 z-30 w-full border-b border-outline-variant bg-surface-container-lowest/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex shrink-0 items-center gap-2.5" onClick={() => setOpen(false)}>
            <span
              aria-hidden="true"
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-container font-display text-xs font-extrabold tracking-tight text-on-primary shadow-sm"
            >
              AJZ
            </span>
            <span className="font-display text-base font-bold tracking-tight text-on-surface sm:text-lg">
              Active Jobz
            </span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
            <NavLink to="/jobs" className={publicLinkClass}>Find jobs</NavLink>
            <NavLink to="/billing" className={publicLinkClass}>Plans</NavLink>
            <NavLink to="/docs" className={publicLinkClass}>Docs</NavLink>
            <NavLink to="/login" className={publicLinkClass}>Log in</NavLink>
          </nav>

          <div className="hidden shrink-0 items-center gap-3 md:flex">
            <Link to="/register" className="btn-primary">
              Get started
              <Icon name="arrow_forward" className="text-[18px]" />
            </Link>
          </div>

          <button
            type="button"
            className="inline-flex items-center justify-center rounded-lg p-2 text-on-surface-variant hover:bg-surface-container-low md:hidden"
            aria-label="Toggle navigation"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
          >
            <Icon name={open ? 'close' : 'menu'} className="text-[24px]" />
          </button>
        </div>

        {open && (
          <nav className="border-t border-outline-variant bg-surface-container-lowest px-4 pb-4 pt-2 md:hidden" aria-label="Mobile">
            <NavLink to="/jobs" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 text-sm font-medium text-on-surface-variant hover:bg-surface-container-low">
              Find jobs
            </NavLink>
            <NavLink to="/billing" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 text-sm font-medium text-on-surface-variant hover:bg-surface-container-low">
              Plans
            </NavLink>
            <NavLink to="/docs" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 text-sm font-medium text-on-surface-variant hover:bg-surface-container-low">
              Docs
            </NavLink>
            <NavLink to="/login" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 text-sm font-medium text-on-surface-variant hover:bg-surface-container-low">
              Log in
            </NavLink>
            <NavLink to="/register" onClick={() => setOpen(false)} className="btn-primary mt-2 w-full">
              Get started
            </NavLink>
          </nav>
        )}
      </header>
    );
  }

  const primaryGroup = user.role === 'employer' ? EMPLOYER_WORKSPACE_LINKS : SEEKER_WORKSPACE_LINKS;
  const secondaryGroup = user.role === 'employer' ? EMPLOYER_MARKET_LINKS : SEEKER_CAREER_LINKS;
  const primaryLabel = user.role === 'employer' ? 'Hiring Workspace' : 'Workspace';
  const secondaryLabel = user.role === 'employer' ? 'Marketplace' : 'Career & Billing';
  const initials = getInitials(user.firstName, user.lastName);

  return (
    <>
      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between gap-2 border-b border-outline-variant bg-surface-container-lowest/95 px-4 backdrop-blur lg:hidden">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            aria-label="Open navigation"
            aria-expanded={open}
            onClick={() => setOpen(true)}
            className="-ml-2 shrink-0 rounded-lg p-2 text-on-surface-variant transition-colors hover:bg-surface-container-low"
          >
            <Icon name="menu" className="text-[24px]" />
          </button>
          <Link to="/" className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-container font-display text-[11px] font-extrabold text-on-primary shadow-sm"
            >
              AJZ
            </span>
            <span className="truncate font-display text-base font-bold text-on-surface">Active Jobz</span>
          </Link>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="badge whitespace-nowrap bg-primary-fixed text-on-primary-fixed">
            {user.role === 'employer' ? 'Employer' : 'Job seeker'}
          </span>
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-outline-variant bg-surface-container-low text-xs font-bold text-primary"
          >
            {initials}
          </span>
        </div>
      </header>

      {/* Mobile backdrop */}
      {open && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-40 bg-on-surface/40 backdrop-blur-[1px] lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      {/* Persistent Desktop Sidebar + Slide-over Mobile Drawer */}
      <aside
        id="side-nav"
        aria-label="Workspace navigation"
        className={cx(
          'fixed left-0 top-0 z-50 flex h-screen w-64 shrink-0 flex-col justify-between border-r border-outline-variant bg-surface-container-lowest p-4 transition-transform duration-200 ease-out lg:sticky lg:z-20 lg:w-60 lg:translate-x-0',
          open ? 'translate-x-0 shadow-elevated' : '-translate-x-full',
        )}
      >
        <div className="flex flex-col gap-5 overflow-y-auto">
          <div className="flex items-center justify-between px-1 pt-0.5">
            <Link to="/" onClick={() => setOpen(false)} className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-container font-display text-xs font-extrabold tracking-tight text-on-primary shadow-sm"
              >
                AJZ
              </span>
              <div className="min-w-0">
                <span className="block truncate font-display text-sm font-bold text-on-surface">
                  Active Jobz
                </span>
                <span className="block text-[11px] font-medium text-on-surface-variant">
                  {user.role === 'employer' ? 'Employer Portal' : 'Candidate Hub'}
                </span>
              </div>
            </Link>
            <button
              type="button"
              aria-label="Close navigation"
              onClick={() => setOpen(false)}
              className="rounded-lg p-1.5 text-on-surface-variant hover:bg-surface-container-low lg:hidden"
            >
              <Icon name="close" className="text-[20px]" />
            </button>
          </div>

          <div className="flex items-center gap-3 rounded-xl border border-outline-variant/80 bg-surface-container-low/70 px-3 py-2.5">
            <span
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-fixed text-xs font-bold text-on-primary-fixed"
            >
              {initials}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-on-surface">
                {user.firstName} {user.lastName}
              </p>
              <p className="truncate text-xs text-on-surface-variant">{user.email}</p>
            </div>
          </div>

          <nav className="flex flex-col gap-5" aria-label="Sidebar">
            <div>
              <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-outline">
                {primaryLabel}
              </p>
              <div className="flex flex-col gap-1">
                {primaryGroup.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setOpen(false)}
                    className={sidebarLinkClass}
                  >
                    <Icon name={item.icon} className="text-[19px]" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                ))}
              </div>
            </div>

            <div>
              <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-outline">
                {secondaryLabel}
              </p>
              <div className="flex flex-col gap-1">
                {secondaryGroup.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setOpen(false)}
                    className={sidebarLinkClass}
                  >
                    <Icon name={item.icon} className="text-[19px]" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                ))}
              </div>
            </div>
          </nav>
        </div>

        <div className="border-t border-outline-variant pt-3">
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-on-surface-variant transition-colors hover:bg-error-container/60 hover:text-on-error-container"
          >
            <Icon name="logout" className="text-[19px]" />
            <span>Log out</span>
          </button>
        </div>
      </aside>
    </>
  );
}
