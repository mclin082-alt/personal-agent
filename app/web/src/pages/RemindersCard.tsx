import type { RemindersState } from '@pa/domain';
import { useCallback, useEffect, useState } from 'react';
import {
  currentSubscription,
  type DeviceState,
  deviceState,
  fetchReminders,
  putReminderSettings,
  removeDevice,
  sendTestReminder,
  turnOff,
  turnOn,
} from '../api/reminders.ts';
import { AlertSelect } from './AlertSelect.tsx';

/** The home-screen guide: one message per place the student can be (design, five states). */
function Guide({ state, onOn, busy }: { state: DeviceState; onOn: () => void; busy: boolean }) {
  const [copied, setCopied] = useState(false);
  switch (state) {
    case 'in_app_browser':
      return (
        <>
          <span className="muted small settings-hint">
            提醒需要在 Safari 里打开。复制链接，到 Safari 粘贴打开，再按下一步添加到主屏幕。
          </span>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              void navigator.clipboard?.writeText(window.location.origin).then(() => setCopied(true));
            }}
          >
            {copied ? '已复制' : '复制链接'}
          </button>
        </>
      );
    case 'safari_not_installed':
      return (
        <ol className="small guide-steps">
          <li>
            点 Safari 底部的 <b>分享</b> 按钮（方框加向上箭头）
          </li>
          <li>
            选 <b>添加到主屏幕</b>
          </li>
          <li>从桌面上的图标打开，回到 设置 → 提醒，打开任务提醒</li>
        </ol>
      );
    case 'not_allowed':
      return (
        <button type="button" disabled={busy} onClick={onOn}>
          开启提醒
        </button>
      );
    case 'denied':
      return (
        <span className="muted small settings-hint">
          通知被关掉了。去 iPhone 设置 → 通知 → 事务助理，打开「允许通知」，再回来这里。
        </span>
      );
    case 'unsupported':
      return (
        <span className="muted small settings-hint">
          这台设备暂时收不到提醒（目前只支持 iPhone / iPad，iOS 16.4 以上）。请在待办页查看。
        </span>
      );
    case 'ready':
      return null;
  }
}

/**
 * Settings → 提醒 (ADR 0035): the switch for this device, the guide to get there, the default
 * alert for new items (also changed by talking to the assistant), and the devices.
 */
export function RemindersCard() {
  const [info, setInfo] = useState<RemindersState | null>(null);
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [place, setPlace] = useState<DeviceState>(deviceState);

  const load = useCallback(async () => {
    try {
      const [state, sub] = await Promise.all([fetchReminders(), currentSubscription()]);
      setInfo(state);
      setOn(sub !== null && state.devices.length > 0);
      setPlace(deviceState());
    } catch {
      setInfo(null);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  if (!info?.publicKey) return null;
  const key = info.publicKey;

  const run = async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true);
    setNote(null);
    try {
      await fn();
      if (done) setNote(done);
    } catch (e) {
      setNote((e as Error).message === 'denied' ? '没有通知权限。' : '没有成功，请稍后再试。');
    } finally {
      setBusy(false);
      await load();
    }
  };
  const switchOn = () => run(() => turnOn(key), '已开启。任务快到时间时，这台设备会收到通知。');

  return (
    <>
      <h3 className="group-title">提醒</h3>
      <ul className="list-plain settings-group">
        <li className="settings-row reminder-card">
          <span>
            任务提醒
            <span className="muted small settings-hint">{info.rule}</span>
          </span>
          {place === 'ready' ? (
            <button
              type="button"
              role="switch"
              aria-checked={on}
              aria-label="任务提醒"
              className={`switch${on ? ' on' : ''}`}
              disabled={busy}
              onClick={() => void (on ? run(turnOff, '这台设备不再收到提醒。') : switchOn())}
            />
          ) : (
            <Guide state={place} onOn={() => void switchOn()} busy={busy} />
          )}
          <p className="small muted wechat-note">
            每一项的提醒时间在它的详情里改，或者直接在对话里说，比如「这个考试提前一天提醒我」。
          </p>
          {on && (
            <p className="small muted wechat-note">
              想在锁屏直接看到是什么事：iPhone 设置 → 通知 → 事务助理 → 显示预览 → 始终。
            </p>
          )}
          {note && <p className="small wechat-note">{note}</p>}
        </li>
        <li className="settings-row">
          <span>
            新事项默认
            <span className="muted small settings-hint">没说什么时候提醒时用它；已有的事项不变</span>
          </span>
          <AlertSelect
            label=""
            value={info.settings.defaultAlertMinutes}
            onChange={(m) => void run(() => putReminderSettings({ defaultAlertMinutes: m }))}
          />
        </li>
        {info.devices.map((d) => (
          <li key={d.id} className="settings-row">
            <span>
              {d.label}
              <span className="muted small settings-hint">
                {d.lastSentAt
                  ? `上次提醒 ${new Date(d.lastSentAt).toLocaleString('zh-CN', { hour12: false })}`
                  : '还没收到过提醒'}
              </span>
            </span>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => void run(() => removeDevice(d.id))}
            >
              移除
            </button>
          </li>
        ))}
        {info.devices.length > 0 && (
          <li className="settings-row">
            <button
              type="button"
              className="link-btn small"
              disabled={busy}
              onClick={() => void run(sendTestReminder, '已发出一条测试通知。')}
            >
              发一条试试
            </button>
          </li>
        )}
      </ul>
    </>
  );
}
