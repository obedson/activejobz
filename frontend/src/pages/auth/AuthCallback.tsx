import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import Alert from '../../components/Alert';
import Spinner from '../../components/Spinner';
import { useAuth } from '../../lib/auth';
import { usePageTitle } from '../../lib/useTitle';

export default function AuthCallback() {
  usePageTitle('Signing in');
  const { exchangeGoogleCredential, user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const ran = useRef(false);

  const state = location.state as { credential?: string; code?: string; role?: 'job_seeker' | 'employer' } | null;
  const credential = state?.credential;
  const code = state?.code;
  const role = state?.role;

  useEffect(() => {
    if (ran.current) return;
    ran.current = true;
    if (!code && !credential) {
      setError('Google sign-in did not complete. Please try again.');
      return;
    }
    exchangeGoogleCredential(code ? { code } : { credential: credential as string }, role)
      .then((loggedIn) => {
        if (loggedIn.id === 0) {
          navigate('/auth/complete', { replace: true });
          return;
        }
        navigate(loggedIn.role === 'employer' ? '/employer' : '/dashboard', { replace: true });
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Google sign-in failed. Please try again.');
      });
  }, [code, credential, role, exchangeGoogleCredential, navigate]);

  if (user && !error) {
    return <Navigate to={user.role === 'employer' ? '/employer' : '/dashboard'} replace />;
  }

  return (
    <div className="mx-auto flex max-w-md flex-col px-4 py-12">
      <div className="card flex flex-col items-center gap-4 p-7 text-center">
        {error ? (
          <>
            <Alert variant="error">{error}</Alert>
            <a href="/login" className="btn-primary">Back to log in</a>
          </>
        ) : (
          <>
            <Spinner />
            <p className="text-sm text-on-surface-variant">Completing your Google sign-in…</p>
          </>
        )}
      </div>
    </div>
  );
}