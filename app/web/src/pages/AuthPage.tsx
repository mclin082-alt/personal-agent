import { DATA_NOTICE_VERSION, PASSWORD_MIN_LENGTH } from '@pa/domain';
import { type FormEvent, useState } from 'react';
import { errorText, login, register, startGuest } from '../api/auth.ts';
import { contactPhrase, useSiteInfo } from '../api/site.ts';
import { DataNotice } from './DataNotice.tsx';

type Mode = 'login' | 'register';

/**
 * Login and sign-up. With the guest trial on (ADR 0038) the page leads with 「先试试，不用注册」;
 * `sheet` is the sign-up form shown to a guest, which turns the guest into the account.
 */
export function AuthPage({
  onDone,
  sheet = false,
  initialMode,
}: {
  onDone: () => void;
  sheet?: boolean;
  initialMode?: Mode;
}) {
  const site = useSiteInfo();
  const contact = site.supportContact;
  const trial = !sheet && site.guestMessageLimit !== null;
  const [mode, setMode] = useState<Mode>(initialMode ?? (sheet ? 'register' : 'login'));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function tryFirst() {
    setBusy(true);
    setError(null);
    try {
      await startGuest();
      onDone();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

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
        const code = value('inviteCode').trim();
        await register({
          ...(code ? { inviteCode: code } : {}),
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
    <>
      {trial && (
        <section className="card trial">
          <h2>先试试，不用注册</h2>
          <p className="muted small">
            把一条通知或截图发给它，看它能不能拆出「做什么、几点截止」。可以先试 {site.guestMessageLimit}{' '}
            条，想继续用再注册，试过的内容都还在。
          </p>
          <button type="button" disabled={busy} onClick={tryFirst}>
            开始试用
          </button>
          <details className="small trial-notice">
            <summary>点「开始试用」即表示同意《数据说明》</summary>
            <DataNotice contact={contact} checkbox={false} />
          </details>
        </section>
      )}
      <section className="card">
        {sheet && (
          <p className="small sheet-lead">
            注册后继续用，试过的内容都还在；到点还会提醒你。已有账号就点「登录」（试用内容不会带过去）。
          </p>
        )}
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
          {mode === 'register' && site.signupCodeRequired && (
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
    </>
  );
}
