import type { MeResponse } from '@pa/domain';
import { BackIcon } from '../Icons.tsx';

function Row({ label, hint, soon }: { label: string; hint?: string; soon?: boolean }) {
  return (
    <li className="settings-row">
      <span>
        {label}
        {hint && <span className="muted small settings-hint">{hint}</span>}
      </span>
      {soon && <span className="badge">Coming soon</span>}
    </li>
  );
}

/** Settings (docs/design/ui-muse-style.md): Memory, Connections, Notifications, Account. */
export function SettingsPage({
  me,
  onBack,
  onLogout,
}: {
  me: MeResponse;
  onBack: () => void;
  onLogout: () => void;
}) {
  return (
    <section>
      <div className="topbar">
        <button type="button" className="icon-btn" aria-label="Back" onClick={onBack}>
          <BackIcon />
        </button>
        <h2 className="page-title">Settings</h2>
      </div>

      <h3 className="group-title">Memory</h3>
      <ul className="list-plain settings-group">
        <Row label="About me" hint="自我介绍，帮助助理理解你" soon />
        <Row label="Timetable" hint="课表，日历会从这里读取" soon />
      </ul>

      <h3 className="group-title">Connections</h3>
      <ul className="list-plain settings-group">
        <Row label="WeChat" soon />
        <Row label="Luckin" soon />
      </ul>

      <h3 className="group-title">Notifications</h3>
      <ul className="list-plain settings-group">
        <Row label="提醒" hint="网页版暂不发送提醒" soon />
      </ul>

      <h3 className="group-title">Account</h3>
      <ul className="list-plain settings-group">
        <li className="settings-row">
          <span>{me.displayName ?? me.loginIdentifier}</span>
        </li>
      </ul>
      <button type="button" className="secondary signout" onClick={onLogout}>
        退出登录
      </button>
    </section>
  );
}
