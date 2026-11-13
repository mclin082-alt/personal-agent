import { useCallback, useEffect, useState } from 'react';
import { fetchPushTest, type PushTestInfo, requestPushTest } from '../api/push.ts';

const DELAYS = [
  { seconds: 10, label: '10 秒后' },
  { seconds: 60, label: '1 分钟后' },
  { seconds: 300, label: '5 分钟后' },
] as const;

function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function pushSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const b64 = (base64url + '='.repeat((4 - (base64url.length % 4)) % 4))
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  const raw = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

const time = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('zh-CN', { hour12: false }) : '';

/** iOS version from the user agent, for the experiment record, e.g. "iOS 18.1". */
function deviceLine(): string {
  const m = navigator.userAgent.match(/OS (\d+)_(\d+)/);
  return `${m ? `iOS ${m[1]}.${m[2]}` : 'not iOS'} · ${isStandalone() ? '桌面图标打开' : '浏览器打开'} · 通知权限：${
    'Notification' in window ? Notification.permission : '不支持'
  }`;
}

async function subscription(publicKey: string): Promise<PushSubscription> {
  const reg = await navigator.serviceWorker.ready;
  const existing = await reg.pushManager.getSubscription();
  if (existing) return existing;
  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
}

/**
 * Settings → 提醒测试 (experiment RM01 part C, 2026-11-13). Checks whether a notification sent by
 * our server reaches this phone, with the screen locked, on time. Shown only when the server has
 * VAPID keys. Not a reminder feature.
 */
export function PushTestCard() {
  const [info, setInfo] = useState<PushTestInfo | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(
    () =>
      fetchPushTest()
        .then(setInfo)
        .catch(() => setInfo(null)),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);
  const pending = info?.last?.state === 'pending';
  useEffect(() => {
    if (!pending) return;
    const t = setInterval(() => void load(), 3000);
    return () => clearInterval(t);
  }, [pending, load]);

  if (!info?.publicKey) return null;
  const key = info.publicKey;

  const ready = pushSupported() && isStandalone();
  const start = async (seconds: number) => {
    setBusy(true);
    setNote(null);
    try {
      // iOS asks only from a tap, so this is the first await of the click.
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        setNote('没有通知权限。去 iPhone 设置 → 通知 → 本 App，打开「允许通知」。');
        return;
      }
      let sub = await subscription(key);
      try {
        await requestPushTest(sub.toJSON(), seconds);
      } catch (e) {
        if ((e as Error).message === 'pending') throw e;
        // An old subscription may belong to another key: renew it once.
        await sub.unsubscribe();
        sub = await subscription(key);
        await requestPushTest(sub.toJSON(), seconds);
      }
      setNote(seconds >= 60 ? '已安排。现在锁屏，把手机放下，等通知。' : '已安排。可以切到别的 App 等通知。');
      await load();
    } catch (e) {
      setNote(
        (e as Error).message === 'pending' ? '上一条测试还在等待发送。' : `没有成功：${(e as Error).message}`,
      );
    } finally {
      setBusy(false);
    }
  };

  const last = info.last;
  return (
    <>
      <h3 className="group-title">提醒</h3>
      <ul className="list-plain settings-group">
        <li className="settings-row wechat-card">
          <span>
            提醒测试
            <span className="muted small settings-hint">
              {ready
                ? '让服务器过一会儿发一条通知，看手机能不能收到。'
                : '先在 Safari 点「分享 → 添加到主屏幕」，再从桌面图标打开这里。需要 iOS 16.4 以上。'}
            </span>
          </span>
          {ready && (
            <div className="row">
              {DELAYS.map((d) => (
                <button
                  key={d.seconds}
                  type="button"
                  disabled={busy || pending}
                  onClick={() => void start(d.seconds)}
                >
                  {d.label}
                </button>
              ))}
            </div>
          )}
          {last && (
            <p className="small muted wechat-note">
              {last.state === 'pending' && `等待发送：预定 ${time(last.dueAt)}`}
              {last.state === 'sent' &&
                `服务器 ${time(last.sentAt)} 已发出（预定 ${time(last.dueAt)}），${last.service} 回应 ${last.status}。看到通知的时间记下来。`}
              {last.state === 'failed' &&
                `发送失败 ${time(last.sentAt)}：${last.service} 回应 ${last.status ?? '无'} ${last.error ?? ''}`}
            </p>
          )}
          <p className="small muted wechat-note">{deviceLine()}</p>
          {note && <p className="small wechat-note">{note}</p>}
        </li>
      </ul>
    </>
  );
}
