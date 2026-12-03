import type { MeResponse } from '@pa/domain';
import { useSupportContact } from '../api/site.ts';
import { BackIcon } from '../Icons.tsx';
import { versionLabel } from '../version.ts';
import { ProactiveCard } from './ProactiveCard.tsx';
import { RemindersCard } from './RemindersCard.tsx';
import { WechatCard } from './WechatCard.tsx';

/** Settings (docs/design/features/ui.md): Connectors, Notifications, Help, Account. Memory lives in 资料库 → 系统文件 (ADR 0044). */
export function SettingsPage({
  me,
  onBack,
  onLogout,
  onSignUp,
}: {
  me: MeResponse;
  onBack: () => void;
  onLogout: () => void;
  /** A guest (ADR 0038): open the sign-up form. */
  onSignUp: () => void;
}) {
  const contact = useSupportContact();
  return (
    <section>
      <div className="topbar">
        <button type="button" className="icon-btn" aria-label="Back" onClick={onBack}>
          <BackIcon />
        </button>
        <h2 className="page-title">设置</h2>
      </div>

      {!me.guest && !me.demo && (
        <>
          <h3 className="group-title">连接</h3>
          <ul className="list-plain settings-group">
            <WechatCard />
          </ul>
        </>
      )}

      {!me.guest && !me.demo && <ProactiveCard />}

      {me.guest ? (
        <>
          <h3 className="group-title">提醒</h3>
          <ul className="list-plain settings-group">
            <li className="settings-row">
              <span>
                到点提醒
                <span className="muted small settings-hint">注册后才能收到提醒，试过的内容都还在。</span>
              </span>
              <button type="button" onClick={onSignUp}>
                注册
              </button>
            </li>
          </ul>
        </>
      ) : me.demo ? null : (
        <RemindersCard />
      )}

      <h3 className="group-title">帮助</h3>
      <ul className="list-plain settings-group">
        <li className="settings-row">
          <span>
            反馈、加额度、删除数据
            <span className="muted small settings-hint">
              {contact ? `联系我们：${contact}` : '在小红书群里联系我们'}
            </span>
          </span>
        </li>
      </ul>

      <h3 className="group-title">账号</h3>
      <ul className="list-plain settings-group">
        <li className="settings-row">
          {me.guest ? (
            <>
              <span>
                试用中（未注册）
                <span className="muted small settings-hint">7 天内不注册，试用内容会自动删除。</span>
              </span>
              <button type="button" onClick={onSignUp}>
                注册
              </button>
            </>
          ) : (
            <span>{me.displayName ?? me.loginIdentifier}</span>
          )}
        </li>
      </ul>
      <button
        type="button"
        className="secondary signout"
        onClick={() => {
          if (me.guest && !window.confirm('退出后试用内容就找不回来了。确定退出？')) return;
          onLogout();
        }}
      >
        {me.guest ? '退出试用' : '退出登录'}
      </button>
      <p className="muted small app-version">版本 {versionLabel()}</p>
    </section>
  );
}
