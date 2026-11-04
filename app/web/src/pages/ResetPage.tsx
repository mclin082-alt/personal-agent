import { PASSWORD_MIN_LENGTH } from '@pa/domain';
import { type FormEvent, useState } from 'react';
import { errorText, resetPassword } from '../api/auth.ts';

export function ResetPage({ token, onDone }: { token: string; onDone: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const newPassword = String(new FormData(e.currentTarget).get('newPassword') ?? '');
    setBusy(true);
    setError(null);
    try {
      await resetPassword({ token, newPassword });
      setDone(true);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <section className="card">
        <p>密码已重置，请用新密码登录。</p>
        <button type="button" onClick={onDone}>
          去登录
        </button>
      </section>
    );
  }
  return (
    <section className="card">
      <h2>重置密码</h2>
      <form onSubmit={submit} className="form">
        <label>
          新密码
          <input
            name="newPassword"
            type="password"
            required
            minLength={PASSWORD_MIN_LENGTH}
            autoComplete="new-password"
          />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy}>
          确认
        </button>
      </form>
    </section>
  );
}
