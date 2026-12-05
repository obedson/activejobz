import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { cx } from '../lib/utils';

const linkClass = ({ isActive }: { isActive: boolean }) =>
  cx(
    'whitespace-nowrap rounded-md px-2.5 py-1.5 text-sm font-medium transition',
    isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900',
  );

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const handleLogout = () => {
    logout();
    setOpen(false);
    navigate('/');
  };

  const seekerLinks = [
    { to: '/dashboard', label: 'Dashboard' },
    { to: '/jobs', label: 'Jobs' },
    { to: '/discover', label: 'AI Search' },
    { to: '/applications', label: 'Applications' },
    { to: '/saved-jobs', label: 'Saved' },
    { to: '/documents', label: 'Documents' },
    { to: '/profile', label: 'Profile' },
    { to: '/billing', label: 'Plans' },
  ];

  const employerLinks = [
    { to: '/employer', label: 'Dashboard' },
    { to: '/employer/jobs', label: 'My jobs' },
    { to: '/employer/jobs/new', label: 'Post a job' },
    { to: '/employer/company', label: 'Company profile' },
    { to: '/jobs', label: 'Browse jobs' },
  ];

  const links = user ? (user.role === 'employer' ? employerLinks : seekerLinks) : [];

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex shrink-0 items-center gap-2.5" onClick={() => setOpen(false)}>
          <span
            aria-hidden="true"
            className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-xs font-extrabold tracking-tight text-white shadow-sm"
          >
            AJZ
          </span>
          <span className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">Active Jobs Zone</span>
        </Link>

        <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
          {!user && (
            <>
              <NavLink to="/jobs" className={linkClass}>Find jobs</NavLink>
              <NavLink to="/billing" className={linkClass}>Plans</NavLink>
              <NavLink to="/login" className={linkClass}>Log in</NavLink>
            </>
          )}
          {user &&
            links.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={linkClass}
                end={link.to === '/dashboard' || link.to === '/employer'}
              >
                {link.label}
              </NavLink>
            ))}
        </nav>

        <div className="hidden shrink-0 items-center gap-3 lg:flex">
          {user ? (
            <>
              <span className="hidden text-sm text-slate-700 xl:inline">
                {user.firstName} {user.lastName}
                <span className="ml-2 badge bg-slate-100 text-slate-700">
                  {user.role === 'employer' ? 'Employer' : 'Job seeker'}
                </span>
              </span>
              <button type="button" onClick={handleLogout} className="btn-secondary">Log out</button>
            </>
          ) : (
            <Link to="/register" className="btn-primary">Get started</Link>
          )}
        </div>

        <button
          type="button"
          className="inline-flex items-center justify-center rounded-md p-2 text-slate-700 hover:bg-slate-100 lg:hidden"
          aria-label="Toggle navigation"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          <svg aria-hidden="true" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
            {open ? (
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            ) : (
              <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5M3.75 17.25h16.5" />
            )}
          </svg>
        </button>
      </div>

      {open && (
        <nav className="border-t border-slate-200 bg-white px-4 pb-4 pt-2 lg:hidden" aria-label="Mobile">
          {user ? (
            <>
              <p className="px-2 pb-2 pt-1 text-xs font-semibold uppercase tracking-wide text-slate-600">
                {user.firstName} {user.lastName} · {user.role === 'employer' ? 'Employer' : 'Job seeker'}
              </p>
              {links.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.to === '/dashboard' || link.to === '/employer'}
                  onClick={() => setOpen(false)}
                  className={({ isActive }) =>
                    cx(
                      'block rounded-md px-3 py-2 text-sm font-medium',
                      isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-700 hover:bg-slate-50',
                    )
                  }
                >
                  {link.label}
                </NavLink>
              ))}
              <button type="button" onClick={handleLogout} className="mt-2 w-full btn-secondary">Log out</button>
            </>
          ) : (
            <>
              <NavLink to="/jobs" onClick={() => setOpen(false)} className="block rounded-md px-3 py-2 text-sm text-slate-700">Find jobs</NavLink>
              <NavLink to="/billing" onClick={() => setOpen(false)} className="block rounded-md px-3 py-2 text-sm text-slate-700">Plans</NavLink>
              <NavLink to="/login" onClick={() => setOpen(false)} className="block rounded-md px-3 py-2 text-sm text-slate-700">Log in</NavLink>
              <NavLink to="/register" onClick={() => setOpen(false)} className="block rounded-md px-3 py-2 text-sm font-semibold text-brand-700">Create account</NavLink>
            </>
          )}
        </nav>
      )}
    </header>
  );
}
