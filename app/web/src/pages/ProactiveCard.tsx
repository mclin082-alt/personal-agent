import {
  formatShanghai,
  LOOK_LABELS,
  LOOK_SLOTS,
  type LookSlot,
  PROACTIVE_PREFERENCES_MAX_CHARS,
  type ProactiveRunView,
  type ProactiveSettings,
  type ProactiveState,
  shanghaiWindows,
} from '@pa/domain';
import { useCallback, useEffect, useState } from 'react';
import { fetchProactive, putProactiveSettings, startLook } from '../api/proactive.ts';

const SLOT_SHORT: Record<LookSlot, string> = { morning: '早', afternoon: '中', evening: '晚' };

const DECISION_TEXT: Record<ProactiveRunView['decision'], string> = {
  running: '进行中',
  send: '发了',
  skip: '没发',
  blocked: '拦下',
  failed: '失败',
};

/** One row of the decision log: when, which look, what was decided and why. */
function RunRow({ r }: { r: ProactiveRunView }) {
  return (
    <li className="settings-row proactive-run">
      <span>
        <span className={`decision decision-${r.decision}`}>{DECISION_TEXT[r.decision]}</span>{' '}
        <span className="muted small">
          {formatShanghai(new Date(r.createdAt))} · {LOOK_LABELS[r.trigger]}
          {r.decision === 'send' && r.feedback
            ? ` · ${r.feedback === 'useful' ? '你说有用' : '你说没用'}`
            : ''}
        </span>
        {r.title && <span className="small settings-hint">「{r.title}」</span>}
        {r.reason && <span className="muted small settings-hint">{r.reason}</span>}
      </span>
    </li>
  );
}

/**
 * Settings → 主动找你 (ADR 0041, docs/design/agent/proactive.md). Shown only to students on the
 * list. The decision log is here so the student can see why nothing came, too.
 */
export function ProactiveCard() {
  const [s, setS] = useState<ProactiveState | null>(null);
  const [prefs, setPrefs] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const load = useCallback(
    () =>
      fetchProactive()
        .then((x) => {
          setS(x);
          setPrefs(x.settings.preferences);
        })
        .catch(() => undefined),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);
  if (!s?.enabled) return null;
  const set = s.settings;
  const save = async (next: Partial<ProactiveSettings>, done?: string) => {
    setBusy(true);
    try {
      const r = await putProactiveSettings({ ...set, ...next });
      setS(r);
      setPrefs(r.settings.preferences);
      setNote(done ?? null);
    } catch {
      setNote('保存失败，请稍后再试。');
    } finally {
      setBusy(false);
    }
  };
  const paused = set.pausedUntil !== null && Date.parse(set.pausedUntil) > Date.now();
  // 「暂停到明天」: until 07:30 tomorrow, when the quiet hours end anyway.
  const tomorrow = new Date(shanghaiWindows(new Date()).nextDay.getTime() + 7.5 * 3_600_000);
  const toggleSlot = (slot: LookSlot) =>
    void save({
      looks: set.looks.includes(slot) ? set.looks.filter((x) => x !== slot) : [...set.looks, slot],
    });

  return (
    <>
      <h3 className="group-title">主动找你</h3>
      <ul className="list-plain settings-group">
        <li className="settings-row">
          <span>
            主动找你
            <span className="muted small settings-hint">
              你没开口的时候，我会定时回看；觉得值得才来找你，带着做好的东西。多数时候我不出声。
            </span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={!set.off}
            aria-label="主动找你"
            className={`switch${set.off ? '' : ' on'}`}
            disabled={busy}
            onClick={() => void save({ off: !set.off })}
          />
        </li>
        {!set.off && (
          <>
            <li className="settings-row proactive-stack">
              <span>
                什么时候回看
                <span className="muted small settings-hint">22:00 到 07:30 不打扰，每天最多 3 条。</span>
              </span>
              <span className="chips proactive-slots">
                {LOOK_SLOTS.map((slot) => (
                  <button
                    key={slot}
                    type="button"
                    className={`chip slot-chip${set.looks.includes(slot) ? ' on' : ''}`}
                    aria-pressed={set.looks.includes(slot)}
                    disabled={busy}
                    onClick={() => toggleSlot(slot)}
                  >
                    {SLOT_SHORT[slot]} {s.lookTimes[slot]}
                  </button>
                ))}
              </span>
            </li>
            <li className="settings-row">
              <span>
                聊完之后回看
                <span className="muted small settings-hint">
                  对话停下 20 分钟后看一次，看有没有能接着做的。
                </span>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={set.afterConversations}
                aria-label="聊完之后回看"
                className={`switch${set.afterConversations ? ' on' : ''}`}
                disabled={busy}
                onClick={() => void save({ afterConversations: !set.afterConversations })}
              />
            </li>
            <li className="settings-row">
              <span>
                暂停
                <span className="muted small settings-hint">
                  {paused && set.pausedUntil
                    ? `暂停到 ${formatShanghai(new Date(set.pausedUntil))}`
                    : '明早 07:30 之前都不找你'}
                </span>
              </span>
              <button
                type="button"
                className="secondary nowrap"
                disabled={busy}
                onClick={() =>
                  void save(
                    { pausedUntil: paused ? null : tomorrow.toISOString() },
                    paused ? '已恢复。' : '已暂停。',
                  )
                }
              >
                {paused ? '恢复' : '暂停到明天'}
              </button>
            </li>
            <li className="settings-row about-me">
              <label htmlFor="proactive-prefs">
                想要什么、不想要什么
                <span className="muted small settings-hint">
                  用你自己的话写，比如「早上别发长的」「考试前一天给我清单」。
                </span>
              </label>
              <textarea
                id="proactive-prefs"
                rows={2}
                maxLength={PROACTIVE_PREFERENCES_MAX_CHARS}
                value={prefs}
                onChange={(e) => setPrefs(e.target.value)}
              />
              <div className="about-me-actions">
                <span className="muted small">
                  {prefs.length} / {PROACTIVE_PREFERENCES_MAX_CHARS}
                </span>
                <button
                  type="button"
                  disabled={busy || prefs.trim() === set.preferences.trim()}
                  onClick={() => void save({ preferences: prefs }, '已保存。')}
                >
                  保存
                </button>
              </div>
            </li>
            <li className="settings-row">
              <span>
                现在回看一次
                <span className="muted small settings-hint">
                  测试用：我会像平时一样判断要不要发，结果记在下面。
                </span>
              </span>
              <button
                type="button"
                className="secondary nowrap"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await startLook();
                    setNote('已开始，大约半分钟后有结果。');
                    setTimeout(() => void load(), 30_000);
                  } catch (err) {
                    setNote(
                      (err as Error).message === '429' ? '今天已经试了 5 次。' : '没能开始，请稍后再试。',
                    );
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                回看
              </button>
            </li>
          </>
        )}
        {note && <li className="small wechat-note settings-row">{note}</li>}
        <li className="settings-row devices-row">
          <details className="devices">
            <summary>
              <span>最近的判断</span>
              <span className="muted">{s.runs.length} 条 ›</span>
            </summary>
            {s.runs.length === 0 ? (
              <p className="muted small">还没有回看过。</p>
            ) : (
              <ul className="list-plain">
                {s.runs.map((r) => (
                  <RunRow key={r.id} r={r} />
                ))}
              </ul>
            )}
            <button type="button" className="link-btn small" onClick={() => void load()}>
              刷新
            </button>
          </details>
        </li>
      </ul>
    </>
  );
}
