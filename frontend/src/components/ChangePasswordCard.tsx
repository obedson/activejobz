import { FormEvent, useState } from 'react';
import Alert from './Alert';
import Icon from './Icon';
import { api, formatApiError } from '../lib/api';
import { useAuth } from '../lib/auth';

export default function ChangePasswordCard() {
  const { updateSessionToken } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match');
      return;
    }

    setSaving(true);
    try {
      const data = await api<{ message: string; token?: string }>('/auth/password', {
        method: 'PATCH',
        body: { currentPassword, newPassword },
      });
      if (data.token) {
        updateSessionToken(data.token);
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice('Password updated. Older sessions have been signed out.');
    } catch (err) {
      setError(formatApiError(err, 'Could not update password'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="card p-6">
      <div className="flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-container text-primary">
          <Icon name="lock" className="text-[19px]" />
        </div>
        <div>
          <h2 className="font-display text-base font-semibold text-on-surface">Account security</h2>
          <p className="text-xs text-on-surface-variant">Change your password to sign out older sessions.</p>
        </div>
      </div>

      {notice && <div className="mt-4"><Alert variant="success">{notice}</Alert></div>}
      {error && <div className="mt-4"><Alert variant="error">{error}</Alert></div>}

      <form onSubmit={submit} className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor="sec-current-pw">Current password</label>
          <input
            id="sec-current-pw"
            type="password"
            className="input"
            autoComplete="current-password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
        </div>
        <div>
          <label className="label" htmlFor="sec-new-pw">New password</label>
          <input
            id="sec-new-pw"
            type="password"
            className="input"
            autoComplete="new-password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
        </div>
        <div>
          <label className="label" htmlFor="sec-confirm-pw">Confirm new password</label>
          <input
            id="sec-confirm-pw"
            type="password"
            className="input"
            autoComplete="new-password"
            required
            minLength={8}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />
        </div>
        <div className="sm:col-span-3">
          <button type="submit" className="btn-secondary" disabled={saving}>
            {saving ? 'Updating...' : 'Update password'}
          </button>
        </div>
      </form>
    </section>
  );
}
