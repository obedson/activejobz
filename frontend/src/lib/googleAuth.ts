export interface GoogleConfig {
  configured: boolean;
  clientId: string | null;
  redirectUri: string | null;
}

export type GoogleAuthPayload = { code: string } | { credential: string };

interface CodeResponse {
  code?: string;
  scope?: string;
  state?: string;
  error?: string;
  error_description?: string;
  error_uri?: string;
}

interface GisError {
  type: 'popup_failed_to_open' | 'popup_closed' | 'unknown';
  message?: string;
}

interface CodeClient {
  requestCode: () => void;
}

interface GoogleAccounts {
  oauth2: {
    initCodeClient(config: {
      client_id: string;
      scope: string;
      ux_mode?: 'popup' | 'redirect';
      callback: (response: CodeResponse) => void;
      error_callback?: (error: GisError) => void;
    }): CodeClient;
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
    const fail = () => {
      scriptPromise = null;
      reject(new Error('Failed to load Google sign-in'));
    };

    const existing = document.querySelector<HTMLScriptElement>('script[data-google-identity]');
    if (existing) {
      if ((window as GoogleWindow).google?.accounts?.oauth2) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', fail, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.setAttribute('data-google-identity', 'true');
    script.onload = () => resolve();
    script.onerror = fail;
    document.head.appendChild(script);
  });

  return scriptPromise;
}

/**
 * Start the Google Identity Services OAuth2 authorization code popup flow.
 * Must be called directly from a user click handler once loadGoogleScript()
 * has resolved so the browser allows the sign-in popup.
 */
export function requestGoogleAuth(clientId: string): Promise<GoogleAuthPayload> {
  const accounts = (window as GoogleWindow).google?.accounts;
  if (!accounts?.oauth2) {
    return loadGoogleScript().then(() => requestGoogleAuthSync(clientId));
  }
  return requestGoogleAuthSync(clientId);
}

function requestGoogleAuthSync(clientId: string): Promise<GoogleAuthPayload> {
  const accounts = (window as GoogleWindow).google?.accounts;
  if (!accounts?.oauth2) {
    return Promise.reject(new Error('Google sign-in is unavailable. Please try again later.'));
  }

  return new Promise<GoogleAuthPayload>((resolve, reject) => {
    let settled = false;
    try {
      const client = accounts.oauth2.initCodeClient({
        client_id: clientId,
        scope: 'openid email profile',
        ux_mode: 'popup',
        callback: (response: CodeResponse) => {
          if (settled) return;
          settled = true;
          if (response.code) {
            resolve({ code: response.code });
            return;
          }
          const detail = response.error_description || response.error_uri || response.error;
          if (detail) {
            reject(new Error(`Google sign-in failed (${detail}).`));
          } else {
            reject(new Error('Google sign-in was cancelled or closed. Please try again.'));
          }
        },
        error_callback: (err: GisError) => {
          if (settled) return;
          settled = true;
          if (err.type === 'popup_failed_to_open') {
            reject(
              new Error('Google sign-in popup was blocked by your browser. Please allow popups and try again.'),
            );
            return;
          }
          reject(new Error('Google sign-in was cancelled or closed. Please try again.'));
        },
      });
      client.requestCode();
    } catch {
      if (!settled) {
        settled = true;
        reject(new Error('Google sign-in was cancelled. Please try again.'));
      }
    }
  });
}
