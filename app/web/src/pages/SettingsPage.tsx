import type { MeResponse, UsageResponse } from '@pa/domain';
import { type ReactNode, useEffect, useState } from 'react';
import { fetchProactive } from '../api/proactive.ts';
import { useSupportContact } from '../api/site.ts';
import {
  BackIcon,
  ChatIcon,
  CloseIcon,
  DocIcon,
  LibrariesIcon,
  MonitorIcon,
  MoonIcon,
  SettingsIcon,
  SunIcon,
} from '../Icons.tsx';
import { ACCENTS, type Mode, readAccent, readMode, saveAccent, saveMode } from '../theme.ts';
import { versionLabel } from '../version.ts';
import { DataNotice } from './DataNotice.tsx';
import { ProactiveCard } from './ProactiveCard.tsx';
import { RemindersCard } from './RemindersCard.tsx';
import { WechatCard } from './WechatCard.tsx';

/**
 * Settings (ADR 0044, Muse's Settings): a window with a list on the left and the section on the
 * right; on a phone the list is a page and each section opens over it. Sections we have:
 * 通用 (account, usage, appearance), 消息渠道 (WeChat), 设备与提醒, 权限 (when it may come to
 * you unasked), 数据, 帮助与支持, 法律信息, and 退出登录 at the bottom. Muse's Browser, Wallet
 * and Secure store are not here: we have none of them. Memory lives in 资料库 → 系统文件.
 */
type Section = 'general' | 'channels' | 'devices' | 'permissions' | 'data' | 'help' | 'legal';

const SECTIONS: readonly { key: Section; label: string; icon: ReactNode }[] = [
  { key: 'general', label: '通用', icon: <SettingsIcon /> },
  { key: 'channels', label: '消息渠道', icon: <ChatIcon /> },
  { key: 'devices', label: '设备与提醒', icon: <MonitorIcon /> },
  { key: 'permissions', label: '权限', icon: <LibrariesIcon /> },
  { key: 'data', label: '数据', icon: <DocIcon /> },
  { key: 'help', label: '帮助与支持', icon: <ChatIcon /> },
  { key: 'legal', label: '法律信息', icon: <DocIcon /> },
];

function useWide(): boolean {
  const q = '(min-width: 700px)';
  const [wide, setWide] = useState(() => window.matchMedia?.(q).matches ?? false);
  useEffect(() => {
    const m = window.matchMedia?.(q);
    if (!m) return;
    const on = () => setWide(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return wide;
}

export function SettingsPage({
  me,
  usage,
  onBack,
  onLogout,
  onSignUp,
}: {
  me: MeResponse;
  usage: UsageResponse | null;
  onBack: () => void;
  onLogout: () => void;
  /** A guest (ADR 0038): open the sign-up form. */
  onSignUp: () => void;
}) {
  const wide = useWide();
  const [section, setSection] = useState<Section | null>(wide ? 'general' : null);
  useEffect(() => {
    if (wide && section === null) setSection('general');
  }, [wide, section]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onBack();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onBack]);
  const current = SECTIONS.find((s) => s.key === section);

  const logout = (
    <button
      type="button"
      className="set-nav-item set-logout"
      onClick={() => {
        if (me.guest && !window.confirm('退出后试用内容就找不回来了。确定退出？')) return;
        onLogout();
      }}
    >
      <BackIcon />
      {me.guest ? '退出试用' : '退出登录'}
    </button>
  );

  return (
    <div className="set-backdrop">
      <div className="set-modal" role="dialog" aria-modal="true" aria-label="设置">
        {(wide || section === null) && (
          <nav className="set-nav" aria-label="设置">
            <div className="set-nav-head">
              <h2 className="set-h">设置</h2>
              {!wide && (
                <button type="button" className="icon-btn set-close" aria-label="关闭" onClick={onBack}>
                  <CloseIcon />
                </button>
              )}
            </div>
            {SECTIONS.map((s) => (
              <button
                key={s.key}
                type="button"
                className="set-nav-item"
                aria-current={section === s.key}
                onClick={() => setSection(s.key)}
              >
                {s.icon}
                {s.label}
              </button>
            ))}
            {logout}
          </nav>
        )}
        {current && (
          <div className="set-body">
            <div className="set-nav-head">
              {!wide && (
                <button type="button" className="icon-btn" aria-label="返回" onClick={() => setSection(null)}>
                  <BackIcon />
                </button>
              )}
              <h2 className="set-h">{current.label}</h2>
              <button type="button" className="icon-btn set-close" aria-label="关闭" onClick={onBack}>
                <CloseIcon />
              </button>
            </div>
            <SectionBody section={current.key} me={me} usage={usage} onSignUp={onSignUp} />
          </div>
        )}
      </div>
    </div>
  );
}

function SectionBody({
  section,
  me,
  usage,
  onSignUp,
}: {
  section: Section;
  me: MeResponse;
  usage: UsageResponse | null;
  onSignUp: () => void;
}) {
  const contact = useSupportContact();
  const shared = me.guest || me.demo;
  const contactLine = contact ? `联系我们：${contact}` : '在小红书群里联系我们';
  switch (section) {
    case 'general':
      return (
        <>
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
                <span>
                  账号
                  <span className="muted small settings-hint">{me.displayName ?? me.loginIdentifier}</span>
                </span>
              )}
            </li>
          </ul>
          {usage && (
            <>
              <h3 className="group-title">用量</h3>
              <ul className="list-plain settings-group">
                <Usage
                  label="今天"
                  used={usage.day.used}
                  limit={usage.day.limit}
                  resetsAt={usage.day.resetsAt}
                />
                <Usage
                  label="本周"
                  used={usage.week.used}
                  limit={usage.week.limit}
                  resetsAt={usage.week.resetsAt}
                />
              </ul>
            </>
          )}
          <h3 className="group-title">外观</h3>
          <Appearance />
          <p className="muted small app-version">版本 {versionLabel()}</p>
        </>
      );
    case 'channels':
      return shared ? (
        <p className="muted">{me.guest ? '注册后可以连接微信。' : '演示账号不能连接微信。'}</p>
      ) : (
        <ul className="list-plain settings-group">
          <WechatCard />
        </ul>
      );
    case 'devices':
      return me.guest ? (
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
      ) : me.demo ? (
        <p className="muted">演示账号不发提醒。</p>
      ) : (
        <RemindersCard />
      );
    case 'permissions':
      return (
        <>
          <p className="muted small">
            对外的动作（下单、发给别人）每次都要你点确认，付款由你自己完成。这里管它什么时候可以不等你开口来找你。
          </p>
          {shared ? <p className="muted">演示和试用账号不会主动来找你。</p> : <Proactive />}
        </>
      );
    case 'data':
      return (
        <ul className="list-plain settings-group">
          <li className="settings-row">
            <span>
              我的记忆
              <span className="muted small settings-hint">
                在「资料库 → 系统文件 → MEMORY.md」里查看和修改。
              </span>
            </span>
          </li>
          <li className="settings-row">
            <span>
              导出或删除全部数据
              <span className="muted small settings-hint">
                {contactLine}。删除账号会删掉所有记忆、待办、文档和图片。
              </span>
            </span>
          </li>
        </ul>
      );
    case 'help':
      return (
        <ul className="list-plain settings-group">
          <li className="settings-row">
            <span>
              反馈、加额度
              <span className="muted small settings-hint">{contactLine}</span>
            </span>
          </li>
        </ul>
      );
    case 'legal':
      return <DataNotice contact={contact} checkbox={false} />;
  }
}

/** ProactiveCard renders nothing for people not on the list; say so instead of an empty page. */
function Proactive() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  useEffect(() => {
    fetchProactive()
      .then((p) => setEnabled(p.enabled))
      .catch(() => setEnabled(false));
  }, []);
  if (enabled === null) return null;
  return enabled ? (
    <ProactiveCard />
  ) : (
    <p className="muted small">主动来找你还在小范围试用；不在名单里时，它只在你开口时回答。</p>
  );
}

function Usage({
  label,
  used,
  limit,
  resetsAt,
}: {
  label: string;
  used: number;
  limit: number;
  resetsAt: string;
}) {
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  const reset = new Date(resetsAt).toLocaleString('zh-CN', {
    timeZone: 'Asia/Shanghai',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  return (
    <li className="settings-row set-usage">
      <span className="set-usage-top">
        <span>
          {label}自动识别 {used} / {limit}
          <span className="muted small settings-hint">{reset} 重置</span>
        </span>
        <span className="muted">已用 {pct}%</span>
      </span>
      <span className="set-bar" aria-hidden="true">
        <i style={{ width: `${pct}%` }} />
      </span>
    </li>
  );
}

function Appearance() {
  const [mode, setMode] = useState<Mode>(readMode);
  const [accent, setAccent] = useState(readAccent);
  const modes: { key: Mode; label: string; icon: ReactNode }[] = [
    { key: 'light', label: '浅色', icon: <SunIcon /> },
    { key: 'dark', label: '深色', icon: <MoonIcon /> },
    { key: 'system', label: '跟随系统', icon: <MonitorIcon /> },
  ];
  return (
    <ul className="list-plain settings-group">
      <li className="settings-row">
        <span>模式</span>
        <fieldset className="set-modes" aria-label="模式">
          {modes.map((m) => (
            <button
              key={m.key}
              type="button"
              aria-pressed={mode === m.key}
              aria-label={m.label}
              onClick={() => {
                setMode(m.key);
                saveMode(m.key);
              }}
            >
              {m.icon}
            </button>
          ))}
        </fieldset>
      </li>
      <li className="settings-row">
        <span>颜色</span>
        <fieldset className="set-accents" aria-label="颜色">
          {ACCENTS.map((a) => (
            <button
              key={a.value}
              type="button"
              aria-pressed={accent === a.value}
              aria-label={a.name}
              style={{ background: a.value }}
              onClick={() => {
                setAccent(a.value);
                saveAccent(a.value);
              }}
            />
          ))}
        </fieldset>
      </li>
    </ul>
  );
}
