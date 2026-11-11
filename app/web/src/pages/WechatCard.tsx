import type { WechatStatusResponse } from '@pa/domain';
import qrcode from 'qrcode-generator';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  disconnectWechat,
  fetchWechatStatus,
  pollWechatConnect,
  startWechatConnect,
} from '../api/channels.ts';

type Attempt = { qrContent: string; step: 'waiting' | 'scanned' | 'need_code' } | null;

function Qr({ text }: { text: string }) {
  const src = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    return qr.createDataURL(6, 12);
  }, [text]);
  return <img className="qr" src={src} alt="微信连接二维码" width={200} height={200} />;
}

/**
 * Settings → Connectors → WeChat (PRD F03, F10; ADR 0031). The student scans a QR code with
 * their own WeChat; after that, text and images sent to the AI contact land in the chat here.
 */
export function WechatCard() {
  const [status, setStatus] = useState<WechatStatusResponse | null>(null);
  const [attempt, setAttempt] = useState<Attempt>(null);
  const [note, setNote] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  // One attempt is polled at a time; leaving the page or starting over ends the loop.
  const run = useRef(0);

  const load = useCallback(
    () =>
      fetchWechatStatus()
        .then(setStatus)
        .catch(() => setNote('读取失败，请稍后再试。')),
    [],
  );
  useEffect(() => {
    void load();
    return () => {
      run.current += 1;
    };
  }, [load]);

  const watch = useCallback(
    async (qrContent: string, verifyCode?: string) => {
      const id = ++run.current;
      let sendCode = verifyCode;
      while (run.current === id) {
        let step: string;
        try {
          step = (await pollWechatConnect(sendCode)).step;
        } catch {
          // The server waits on WeChat; a dropped request is retried after a pause.
          await new Promise((r) => setTimeout(r, 2000));
          continue;
        }
        sendCode = undefined;
        if (run.current !== id) return;
        if (step === 'connected') {
          setAttempt(null);
          setNote('已连接。现在可以在微信里把通知发给 AI 联系人。');
          await load();
          return;
        }
        if (step === 'expired' || step === 'failed' || step === 'none') {
          setAttempt(null);
          setNote(step === 'failed' ? '连接没有成功，请重新扫码。' : '二维码已过期，请重新获取。');
          return;
        }
        if (step === 'need_code') {
          // Wait for the student to type the digits WeChat shows.
          setAttempt({ qrContent, step });
          return;
        }
        setAttempt({ qrContent, step: step === 'scanned' ? 'scanned' : 'waiting' });
      }
    },
    [load],
  );

  const start = async () => {
    setBusy(true);
    setNote(null);
    try {
      const { qrContent } = await startWechatConnect();
      setAttempt({ qrContent, step: 'waiting' });
      void watch(qrContent);
    } catch {
      setNote('暂时拿不到二维码，请稍后再试。');
    } finally {
      setBusy(false);
    }
  };

  const disconnect = async () => {
    if (!window.confirm('断开微信？之后微信里发的内容不会再进入这里。')) return;
    run.current += 1;
    setAttempt(null);
    await disconnectWechat().catch(() => setNote('断开失败，请稍后再试。'));
    await load();
  };

  if (!status) return <li className="settings-row">WeChat</li>;
  if (status.state === 'off') {
    return (
      <li className="settings-row">
        <span>WeChat</span>
        <span className="badge">Coming soon</span>
      </li>
    );
  }

  const hint =
    status.state === 'active'
      ? '已连接：在微信里发给 AI 联系人的文字和图片会出现在聊天里'
      : status.state === 'expired'
        ? '连接已失效，请重新扫码'
        : '连接后，可以直接在微信里把通知转给助理（文字或图片）';

  return (
    <li className="settings-row wechat-card">
      <div className="wechat-head">
        <span>
          WeChat
          <span className="muted small settings-hint">{hint}</span>
        </span>
        {status.state === 'active' ? (
          <button type="button" className="secondary" onClick={disconnect}>
            断开
          </button>
        ) : (
          !attempt && (
            <button type="button" onClick={start} disabled={busy}>
              {status.state === 'expired' ? '重新连接' : '连接'}
            </button>
          )
        )}
      </div>
      {attempt && (
        <div className="wechat-connect">
          <Qr text={attempt.qrContent} />
          <p className="small">
            {attempt.step === 'scanned'
              ? '已扫码，请在微信里确认。'
              : '用微信扫一扫。如果微信里已连接别的 AI 助理，微信会提示替换。'}
          </p>
          <p className="small muted">
            正在用这台手机？
            <a href={attempt.qrContent} target="_blank" rel="noreferrer">
              在微信中打开链接
            </a>
            ，或长按二维码识别。
          </p>
          {attempt.step === 'need_code' && (
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault();
                if (!/^\d+$/.test(code)) return;
                const c = code;
                setCode('');
                setAttempt({ qrContent: attempt.qrContent, step: 'scanned' });
                void watch(attempt.qrContent, c);
              }}
            >
              <input
                inputMode="numeric"
                aria-label="微信显示的数字"
                placeholder="输入微信显示的数字"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 8))}
              />
              <button type="submit">继续</button>
            </form>
          )}
          <button
            type="button"
            className="link"
            onClick={() => {
              run.current += 1;
              setAttempt(null);
            }}
          >
            取消
          </button>
        </div>
      )}
      {note && <p className="small muted wechat-note">{note}</p>}
    </li>
  );
}
