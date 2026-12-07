import { useEffect, useRef } from 'react';
import { loadGoogleScript, requestGoogleCredential, type GoogleWindow } from '../lib/googleAuth';

interface GoogleButtonProps {
  label?: string;
  onSuccess: (credential: string) => void;
  onError: (message: string) => void;
  disabled?: boolean;
  clientId: string;
  fullWidth?: boolean;
}

export default function GoogleButton({
  label = 'Continue with Google',
  onSuccess,
  onError,
  disabled,
  clientId,
  fullWidth,
}: GoogleButtonProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);
  onSuccessRef.current = onSuccess;
  onErrorRef.current = onError;

  useEffect(() => {
    let cancelled = false;

    loadGoogleScript()
      .then(() => {
        if (cancelled || !containerRef.current) return;
        const el = containerRef.current;
        el.innerHTML = '';
        const button = document.createElement('button');
        button.type = 'button';
        button.className = [
          'flex items-center justify-center gap-3 rounded-lg border border-outline-variant',
          'bg-surface-container-lowest px-4 py-2.5 text-sm font-semibold text-on-surface',
          'transition-colors hover:bg-surface-container-low',
          fullWidth ? 'w-full' : '',
          disabled ? 'cursor-not-allowed opacity-60' : '',
        ].join(' ');
        button.setAttribute('aria-label', label);
        button.innerHTML = `
          <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
            <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3l5.7-5.7C34.5 6.1 29.5 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"/>
            <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3l5.7-5.7C34.5 6.1 29.5 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
            <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
            <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.1-4.1 5.5l6.2 5.2C41 35.4 44 30.2 44 24c0-1.3-.1-2.6-.4-3.9z"/>
          </svg>
          <span>${label}</span>
        `;
        button.addEventListener('click', () => {
          const latest = (window as GoogleWindow).google?.accounts?.oauth2;
          if (!latest) {
            onErrorRef.current('Google sign-in is unavailable. Please try again later.');
            return;
          }
          requestGoogleCredential(clientId)
            .then((credential) => onSuccessRef.current(credential))
            .catch((err: unknown) => {
              onErrorRef.current(err instanceof Error ? err.message : 'Google sign-in failed');
            });
        });
        el.appendChild(button);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          onErrorRef.current(err instanceof Error ? err.message : 'Failed to load Google sign-in');
        }
      });

    return () => {
      cancelled = true;
      if (containerRef.current) containerRef.current.innerHTML = '';
    };
  }, [clientId, disabled, fullWidth, label]);

  return <div ref={containerRef} className={fullWidth ? 'w-full' : ''} />;
}