export interface GoogleConfig {
  configured: boolean;
  clientId: string | null;
  redirectUri: string | null;
}

interface CredentialResponse {
  credential?: string;
  select_by?: string;
  error?: string;
  error_description?: string;
  error_uri?: string;
}

interface TokenClient {
  requestAccessToken: (overrides: { prompt: string }) => void;
}

interface GoogleAccounts {
  oauth2: {
    initTokenClient(config: {
      client_id: string;
      scope: string;
      callback: (response: CredentialResponse) => void;
    }): TokenClient;
  };
}

export interface GoogleWindow {
  google?: { accounts?: GoogleAccounts };
}

let scriptPromise: Promise<void> | null = null;

export function loadGoogleScript(): Promise<void> {
  if ((window as GoogleWindow).google?.accounts?.oauth2) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-google-identity]');
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('Failed to load Google sign-in')));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.setAttribute('data-google-identity', 'true');
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Google sign-in'));
    document.head.appendChild(script);
  });

  return scriptPromise;
}

export async function requestGoogleCredential(clientId: string): Promise<string> {
  await loadGoogleScript();
  const accounts = (window as GoogleWindow).google?.accounts;
  if (!accounts?.oauth2) {
    throw new Error('Google sign-in is unavailable. Please try again later.');
  }

  return new Promise<string>((resolve, reject) => {
    try {
      const client = accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: 'openid email profile',
        callback: (response: CredentialResponse) => {
          if (response.credential) {
            resolve(response.credential);
            return;
          }
          const detail = response.error_description || response.error_uri || response.error;
          if (detail) {
            reject(new Error(`Google sign-in failed (${detail}).`));
          } else {
            reject(new Error('Google sign-in was cancelled or closed. Please try again.'));
          }
        },
      });
      client.requestAccessToken({ prompt: 'select_account' });
    } catch {
      reject(new Error('Google sign-in was cancelled. Please try again.'));
    }
  });
}