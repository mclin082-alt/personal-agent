import type { MemoryView, MeResponse } from '@pa/domain';
import { useCallback, useEffect, useState } from 'react';
import { deleteMemory, fetchMemories } from '../api/memory.ts';
import { useSupportContact } from '../api/site.ts';
import { BackIcon } from '../Icons.tsx';
import { WechatCard } from './WechatCard.tsx';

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

/** Memory files written from the student's own actions (LK01-E03): readable and deletable. */
function MemoryFiles() {
  const [files, setFiles] = useState<MemoryView[]>([]);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(
    () =>
      fetchMemories()
        .then(setFiles)
        .catch(() => setError('读取失败，请稍后再试。')),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <>
      {files.map((f) => (
        <li key={f.name} className="settings-row memory-file">
          <span>
            {f.title}
            <span className="muted small settings-hint pre">{f.body}</span>
          </span>
          <button
            type="button"
            className="secondary"
            onClick={async () => {
              if (!window.confirm(`删除「${f.title}」记忆？下次需要重新告诉我。`)) return;
              await deleteMemory(f.name).catch(() => setError('删除失败，请稍后再试。'));
              await load();
            }}
          >
            删除
          </button>
        </li>
      ))}
      {error && <li className="error small">{error}</li>}
    </>
  );
}

/** Settings (docs/design/ui-muse-style.md): Memory, Connectors, Notifications, Account. */
export function SettingsPage({
  me,
  onBack,
  onLogout,
}: {
  me: MeResponse;
  onBack: () => void;
  onLogout: () => void;
}) {
  const contact = useSupportContact();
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
        <MemoryFiles />
        <Row label="About me" hint="自我介绍，帮助助理理解你" soon />
        <Row label="Timetable" hint="课表，日历会从这里读取" soon />
      </ul>

      <h3 className="group-title">Connectors</h3>
      <ul className="list-plain settings-group">
        <WechatCard />
        <Row label="Luckin" soon />
      </ul>

      <h3 className="group-title">Notifications</h3>
      <ul className="list-plain settings-group">
        <Row label="提醒" hint="网页版暂不发送提醒" soon />
      </ul>

      <h3 className="group-title">Help</h3>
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
