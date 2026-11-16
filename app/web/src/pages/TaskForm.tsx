import {
  formatShanghai,
  type RepeatRule,
  repeatWord,
  shanghaiAt,
  shanghaiDate,
  shanghaiIso,
  type TaskFields,
  type TaskType,
  type TaskView,
} from '@pa/domain';
import { type FormEvent, useState } from 'react';
import { AlertSelect } from './AlertSelect.tsx';
import { addDays } from './calendar-utils.ts';

export const TYPE_LABEL: Record<TaskType, string> = {
  submit: '提交',
  attend: '参加',
  collect: '领取',
  other: '事项',
};

export function formatDue(iso: string | null): string {
  return iso ? formatShanghai(new Date(iso)) : '无截止时间';
}

/** `11月10日 周二 14:00–14:30` for an event, `… 全天` for an all-day one, else the deadline. */
export function formatWhen(t: {
  dueAt: string | null;
  startAt: string | null;
  allDay?: boolean | undefined;
}): string {
  if (!t.startAt || !t.dueAt) return formatDue(t.dueAt);
  if (t.allDay) return `${formatShanghai(new Date(t.startAt)).slice(0, -6)} 全天`;
  // An event whose end was not given is stored with start = end (chat round 2).
  if (new Date(t.startAt).getTime() === new Date(t.dueAt).getTime())
    return formatShanghai(new Date(t.startAt));
  return `${formatShanghai(new Date(t.startAt))}–${formatShanghai(new Date(t.dueAt)).slice(-5)}`;
}

const timeOf = (iso: string) => shanghaiIso(new Date(iso)).slice(11, 16);
const dateOf = (iso: string) => shanghaiDate(new Date(iso));
const plusHour = (hm: string) => {
  const [h = 0, m = 0] = hm.split(':').map(Number);
  return h >= 23 ? '23:59' : `${String(h + 1).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

type Kind = 'event' | 'task';
type Freq = 'never' | RepeatRule['freq'];

/** A new item by hand: the tapped slot (a one-hour block) or +. */
export interface Draft {
  readonly date: string;
  /** Minute of the tapped hour; null = + (the next full hour today, else 09:00). */
  readonly minute: number | null;
}

/**
 * The one form for an item (N17, docs/design/features/ui.md): a 日程 / 待办 switch on top, then
 * Apple's rows. 日程: 标题 · 开始 · 结束 · 全天 · 重复 · 地点 · 提醒 · 第二次提醒 · 备注. 待办: 标题 ·
 * 备注 · 截止日期 · 时间 (off = date only, due 23:59) · 重复 · 提醒 · 第二次提醒 · 地点. The
 * assistant fills the same fields; the server checks both the same way. No model call.
 */
export function TaskForm({
  task = null,
  initial = null,
  draft = null,
  submitLabel = '保存',
  onSubmit,
  onDelete,
  onClose,
}: {
  /** An existing item. */
  task?: TaskView | null;
  /** Fields of a card made before N17 (no id yet). */
  initial?: TaskFields | null;
  draft?: Draft | null;
  submitLabel?: string;
  /** Saves; true when it worked (the form then closes). */
  onSubmit: (fields: TaskFields, repeat: RepeatRule | null) => Promise<boolean>;
  /** Only for an existing item: 「删除」. */
  onDelete?: () => Promise<boolean>;
  onClose: () => void;
}) {
  const src = task ?? initial;
  const now = new Date();
  const today = shanghaiDate(now);
  const startIso = src?.startAt ?? null;
  const dueIso = src?.dueAt ?? null;
  const draftTime =
    draft?.minute != null
      ? `${String(Math.floor(draft.minute / 60)).padStart(2, '0')}:00`
      : draft?.date === today
        ? plusHour(`${timeOf(now.toISOString()).slice(0, 2)}:00`)
        : '09:00';
  const [kind, setKind] = useState<Kind>(src ? (startIso ? 'event' : 'task') : 'event');
  const [title, setTitle] = useState(src?.title ?? '');
  const [allDay, setAllDay] = useState(src?.allDay ?? false);
  const [startDate, setStartDate] = useState(startIso ? dateOf(startIso) : (draft?.date ?? today));
  const [startTime, setStartTime] = useState(startIso && !src?.allDay ? timeOf(startIso) : draftTime);
  const sameAsStart = !!startIso && !!dueIso && new Date(startIso).getTime() === new Date(dueIso).getTime();
  const [endDate, setEndDate] = useState(startIso && dueIso ? dateOf(dueIso) : (draft?.date ?? today));
  const [endTime, setEndTime] = useState(
    startIso && dueIso && !sameAsStart && !src?.allDay
      ? timeOf(dueIso)
      : plusHour(startIso && !src?.allDay ? timeOf(startIso) : draftTime),
  );
  const [dueDate, setDueDate] = useState(dueIso ? dateOf(dueIso) : (draft?.date ?? today));
  const [timeOn, setTimeOn] = useState(dueIso && !startIso ? !src?.allDay : draft?.minute != null);
  const [dueTime, setDueTime] = useState(dueIso && !startIso && !src?.allDay ? timeOf(dueIso) : draftTime);
  const [freq, setFreq] = useState<Freq>('never');
  const [weekdays, setWeekdays] = useState<number[]>([]);
  const [until, setUntil] = useState(addDays(draft?.date ?? today, 28));
  const [location, setLocation] = useState(src?.location ?? '');
  const [notes, setNotes] = useState(src?.requirements ?? '');
  // A new item starts without an alert value: the server gives it the student's default.
  const [alert, setAlert] = useState<number | null | undefined>(task ? task.alertMinutes : src?.alertMinutes);
  const [alert2, setAlert2] = useState<number | null>(task?.alertMinutes2 ?? null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const isNew = !task;

  function fields(): TaskFields | string {
    if (!title.trim()) return '请填写标题。';
    const type: TaskType =
      src && (kind === 'event') === !!startIso ? src.type : kind === 'event' ? 'attend' : 'submit';
    const base = {
      type,
      title: title.trim(),
      location: location.trim() || null,
      requirements: notes.trim() || null,
      ...(alert !== undefined ? { alertMinutes: alert } : {}),
      alertMinutes2: alert2,
    };
    if (kind === 'task') {
      return {
        ...base,
        startAt: null,
        dueAt: shanghaiAt(dueDate, timeOn ? dueTime : '23:59'),
        allDay: !timeOn,
      };
    }
    const startAt = shanghaiAt(startDate, allDay ? '00:00' : startTime);
    const dueAt = shanghaiAt(endDate, allDay ? '23:59' : endTime);
    if (new Date(dueAt) < new Date(startAt)) return '结束要晚于开始。';
    return { ...base, startAt, dueAt, allDay };
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const f = fields();
    if (typeof f === 'string') {
      setProblem(f);
      return;
    }
    let repeat: RepeatRule | null = null;
    if (isNew && freq !== 'never') {
      const first = kind === 'event' ? startDate : dueDate;
      if (until < first) {
        setProblem('重复的结束日期要在第一次之后。');
        return;
      }
      repeat = { freq, weekdays: freq === 'weekly' ? weekdays : [], until };
    }
    setProblem(null);
    setBusy(true);
    try {
      if (await onSubmit(f, repeat)) onClose();
    } finally {
      setBusy(false);
    }
  }

  const switchRow = (label: string, on: boolean, set: (v: boolean) => void) => (
    <div className="fm-row">
      <span>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        className={`fm-switch${on ? ' on' : ''}`}
        onClick={() => set(!on)}
      >
        <span />
      </button>
    </div>
  );

  const repeatRows = isNew ? (
    <>
      <label className="fm-row">
        <span>重复</span>
        <select value={freq} onChange={(e) => setFreq(e.target.value as Freq)}>
          <option value="never">永不</option>
          <option value="daily">每天</option>
          <option value="weekly">每周</option>
          <option value="monthly">每月</option>
        </select>
      </label>
      {freq === 'weekly' && (
        <fieldset className="fm-row fm-weekdays">
          <legend className="fm-sr">每周哪几天</legend>
          {[1, 2, 3, 4, 5, 6, 7].map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={weekdays.includes(d)}
              onClick={() => setWeekdays((w) => (w.includes(d) ? w.filter((x) => x !== d) : [...w, d]))}
            >
              {['', '一', '二', '三', '四', '五', '六', '日'][d]}
            </button>
          ))}
        </fieldset>
      )}
      {freq !== 'never' && (
        <label className="fm-row">
          <span>结束重复</span>
          <input type="date" value={until} required onChange={(e) => setUntil(e.target.value)} />
        </label>
      )}
    </>
  ) : task?.repeatRule ? (
    <div className="fm-row">
      <span>重复</span>
      <span className="muted small">{repeatWord(task.repeatRule)}（每次是单独的一项）</span>
    </div>
  ) : null;

  const alertRows = (
    <div className="fm-group">
      <AlertSelect value={alert} onChange={setAlert} allowDefault={alert === undefined} />
      <AlertSelect value={alert2} onChange={setAlert2} label="第二次提醒" offLabel="无" />
    </div>
  );
  const locationRow = (
    <label className="fm-group fm-row">
      <span className="fm-sr">地点</span>
      <input
        placeholder="地点"
        maxLength={120}
        value={location}
        onChange={(e) => setLocation(e.target.value)}
      />
    </label>
  );

  return (
    <form className="fm" onSubmit={submit}>
      <div className="fm-top">
        <button type="button" className="fm-round" aria-label="取消" onClick={onClose}>
          ✕
        </button>
        <div className="fm-kind" role="tablist" aria-label="类型">
          {(['event', 'task'] as const).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => setKind(k)}>
              {k === 'event' ? '日程' : '待办'}
            </button>
          ))}
        </div>
        <button type="submit" className="fm-round primary" aria-label={submitLabel} disabled={busy}>
          ✓
        </button>
      </div>

      <div className="fm-group">
        <label className="fm-row">
          <span className="fm-sr">标题</span>
          <input
            className="fm-title"
            placeholder="标题"
            maxLength={80}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        {kind === 'task' && (
          <label className="fm-row">
            <span className="fm-sr">备注</span>
            <input
              placeholder="备注"
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
        )}
      </div>

      {kind === 'event' ? (
        <>
          <div className="fm-group">
            <div className="fm-row">
              <span>开始</span>
              <span className="fm-when">
                <input
                  type="date"
                  aria-label="开始日期"
                  value={startDate}
                  required
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    if (endDate < e.target.value) setEndDate(e.target.value);
                  }}
                />
                {!allDay && (
                  <input
                    type="time"
                    aria-label="开始时间"
                    value={startTime}
                    required
                    onChange={(e) => {
                      setStartTime(e.target.value);
                      if (endDate === startDate && endTime <= e.target.value)
                        setEndTime(plusHour(e.target.value));
                    }}
                  />
                )}
              </span>
            </div>
            <div className="fm-row">
              <span>结束</span>
              <span className="fm-when">
                <input
                  type="date"
                  aria-label="结束日期"
                  value={endDate}
                  min={startDate}
                  required
                  onChange={(e) => setEndDate(e.target.value)}
                />
                {!allDay && (
                  <input
                    type="time"
                    aria-label="结束时间"
                    value={endTime}
                    required
                    onChange={(e) => setEndTime(e.target.value)}
                  />
                )}
              </span>
            </div>
            {switchRow('全天', allDay, setAllDay)}
            {repeatRows}
          </div>
          {locationRow}
          {alertRows}
          <label className="fm-group fm-row">
            <span className="fm-sr">备注</span>
            <textarea
              placeholder="备注"
              rows={3}
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
        </>
      ) : (
        <>
          <div className="fm-group">
            <label className="fm-row">
              <span>截止日期</span>
              <input type="date" value={dueDate} required onChange={(e) => setDueDate(e.target.value)} />
            </label>
            <div className="fm-row">
              <span>时间</span>
              <span className="fm-when">
                {timeOn && (
                  <input
                    type="time"
                    aria-label="截止时间"
                    value={dueTime}
                    required
                    onChange={(e) => setDueTime(e.target.value)}
                  />
                )}
                <button
                  type="button"
                  role="switch"
                  aria-checked={timeOn}
                  aria-label="指定时间"
                  className={`fm-switch${timeOn ? ' on' : ''}`}
                  onClick={() => setTimeOn(!timeOn)}
                >
                  <span />
                </button>
              </span>
            </div>
            {repeatRows}
          </div>
          {!timeOn && <p className="fm-note">关掉「时间」就是只有日期，按当天 23:59 截止。</p>}
          {alertRows}
          {locationRow}
        </>
      )}

      {problem && (
        <p className="error" role="alert">
          {problem}
        </p>
      )}
      {onDelete &&
        (confirmDelete ? (
          <div className="fm-group fm-delete-confirm">
            <span>删除「{task?.title}」？</span>
            <button
              type="button"
              className="danger"
              onClick={async () => {
                if (await onDelete()) onClose();
              }}
            >
              删除
            </button>
            <button type="button" className="secondary" onClick={() => setConfirmDelete(false)}>
              不删
            </button>
          </div>
        ) : (
          <button type="button" className="fm-group fm-delete" onClick={() => setConfirmDelete(true)}>
            删除
          </button>
        ))}
    </form>
  );
}
