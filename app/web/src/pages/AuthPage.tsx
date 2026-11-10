import { DATA_NOTICE_VERSION, PASSWORD_MIN_LENGTH } from '@pa/domain';
import { type FormEvent, useState } from 'react';
import { errorText, login, register } from '../api/auth.ts';
import { contactPhrase, useSupportContact } from '../api/site.ts';
import { DataNotice } from './DataNotice.tsx';

type Mode = 'login' | 'register';

export function AuthPage({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<Mode>('login');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const contact = useSupportContact();

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const value = (k: string) => String(f.get(k) ?? '');
    setBusy(true);
    setError(null);
    try {
      if (mode === 'login') {
        await login({ loginIdentifier: value('loginIdentifier'), password: value('password') });
      } else {
        const displayName = value('displayName').trim();
        await register({
          inviteCode: value('inviteCode'),
          // The checkbox is required, so reaching here means the student accepted this version.
          dataNoticeVersion: DATA_NOTICE_VERSION,
          loginIdentifier: value('loginIdentifier'),
          password: value('password'),
          ...(displayName ? { displayName } : {}),
        });
      }
      onDone();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card">
      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={mode === 'login'} onClick={() => setMode('login')}>
          登录
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'register'}
          onClick={() => setMode('register')}
        >
          注册
        </button>
      </div>
      <form onSubmit={submit} className="form" key={mode}>
        {mode === 'register' && (
          <label>
            注册码
            <input name="inviteCode" required autoComplete="off" autoCapitalize="characters" />
          </label>
        )}
        <label>
          手机号或邮箱
          <input name="loginIdentifier" required autoComplete="username" inputMode="email" />
        </label>
        <label>
          密码
          <input
            name="password"
            type="password"
            required
            minLength={mode === 'register' ? PASSWORD_MIN_LENGTH : 1}
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
          />
        </label>
        {mode === 'register' && (
          <label>
            称呼（可选）
            <input name="displayName" maxLength={40} autoComplete="nickname" />
          </label>
        )}
        {mode === 'register' && <DataNotice contact={contact} />}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy}>
          {mode === 'login' ? '登录' : '注册'}
        </button>
        {mode === 'login' && (
          <p className="muted small">忘记密码？请{contactPhrase(contact)}获取重置链接。</p>
        )}
      </form>
    </section>
  );
}
