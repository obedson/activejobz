import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import GoogleButton from './GoogleButton';
import { api } from '../lib/api';
import type { GoogleAuthPayload, GoogleConfig } from '../lib/googleAuth';

interface GoogleSignInButtonProps {
  role?: 'job_seeker' | 'employer';
  label?: string;
}

export default function GoogleSignInButton({ role, label = 'Continue with Google' }: GoogleSignInButtonProps) {
  const navigate = useNavigate();
  const [config, setConfig] = useState<GoogleConfig | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    api<GoogleConfig>('/auth/google/config')
      .then((data) => {
        if (mounted.current) setConfig(data.configured && data.clientId ? data : null);
      })
      .catch(() => {
        if (mounted.current) setConfig(null);
      });
    return () => {
      mounted.current = false;
    };
  }, []);

  const handleSuccess = useCallback(
    (payload: GoogleAuthPayload) => {
      setError(null);
      navigate('/auth/callback', { state: { ...payload, role } });
    },
    [navigate, role],
  );

  const handleError = useCallback((message: string) => {
    setError(message);
  }, []);

  if (!config?.clientId) return null;

  return (
    <div className="space-y-2">
      <GoogleButton
        clientId={config.clientId}
        label={label}
        onSuccess={handleSuccess}
        onError={handleError}
        fullWidth
      />
      {error && <p className="text-center text-xs text-error">{error}</p>}
    </div>
  );
}

