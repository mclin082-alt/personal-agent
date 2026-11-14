import {
  alertWord,
  formatShanghai,
  shanghaiIso,
  TASK_TYPES,
  type TaskFields,
  type TaskType,
  validTimeRange,
} from '@pa/domain';
import { type FormEvent, useState } from 'react';
import { AlertSelect } from './AlertSelect.tsx';

export const TYPE_LABEL: Record<TaskType, string> = {
  submit: '提交',
  attend: '参加',
  collect: '领取',
  other: '事项',
};

/** `datetime-local` value in Asia/Shanghai, and back (the pilot is in one time zone). */
function toLocalInput(iso: string | null): string {
  return iso ? shanghaiIso(new Date(iso)).slice(0, 16) : '';
}
function fromLocalInput(v: string): string | null {
  return v ? new Date(`${v}:00+08:00`).toISOString() : null;
}

export function formatDue(iso: string | null): string {
  return iso ? formatShanghai(new Date(iso)) : '无截止时间';
}

/** `11月10日 周二 14:00–14:30` for an appointment, else the deadline. */
export function formatWhen(t: { dueAt: string | null; startAt: string | null }): string {
  if (!t.startAt || !t.dueAt) return formatDue(t.dueAt);
  // An event whose end was not given is stored with start = end (chat round 2).
  if (t.startAt === t.dueAt || new Date(t.startAt).getTime() === new Date(t.dueAt).getTime())
    return formatShanghai(new Date(t.startAt));
  return `${formatShanghai(new Date(t.startAt))}–${formatShanghai(new Date(t.dueAt)).slice(-5)}`;
}

export function TaskForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: TaskFields;
  submitLabel: string;
  onSubmit: (fields: TaskFields) => Promise<void>;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // When to notify is an ordinary field (ADR 0035 round 2). A new item typed by hand starts
  // without a value: the server then gives it the student's default.
  const [alert, setAlert] = useState<number | null | undefined>(initial.alertMinutes);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? '').trim();
    const startAt = fromLocalInput(text('startAt'));
    const fields: TaskFields = {
      type: text('type') as TaskType,
      title: text('title'),
      // An event may leave the end empty: it is stored as start = end (chat round 2).
      dueAt: fromLocalInput(text('dueAt')) ?? startAt,
      startAt,
      location: text('location') || null,
      requirements: text('requirements') || null,
      ...(alert !== undefined ? { alertMinutes: alert } : {}),
    };
    if (!validTimeRange(fields.startAt, fields.dueAt)) {
      setProblem('结束时间要晚于开始时间。');
      return;
    }
    setProblem(null);
    setBusy(true);
    try {
      await onSubmit(fields);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="form" onSubmit={submit}>
      <label>
        类型
        <select name="type" defaultValue={initial.type}>
          {TASK_TYPES.map((t) => (
            <option key={t} value={t}>
              {TYPE_LABEL[t]}
            </option>
          ))}
        </select>
      </label>
      <label>
        事项
        <input name="title" required maxLength={80} defaultValue={initial.title} />
      </label>
      <label>
        开始时间（日程才填）
        <input name="startAt" type="datetime-local" defaultValue={toLocalInput(initial.startAt)} />
      </label>
      <label>
        截止 / 结束时间（日程可不填）
        <input name="dueAt" type="datetime-local" defaultValue={toLocalInput(initial.dueAt)} />
      </label>
      {alert === undefined ? (
        <label className="task-alert small">
          提醒
          <select
            value="default"
            onChange={(e) => setAlert(e.target.value === 'off' ? null : Number(e.target.value))}
          >
            <option value="default">按默认</option>
            {[0, 5, 10, 15, 30, 60, 120, 1440, 2880].map((m) => (
              <option key={m} value={String(m)}>
                {alertWord(m)}
              </option>
            ))}
            <option value="off">不提醒</option>
          </select>
        </label>
      ) : (
        <AlertSelect value={alert} onChange={setAlert} />
      )}
      <label>
        地点
        <input name="location" maxLength={120} defaultValue={initial.location ?? ''} />
      </label>
      <label>
        要求
        <input name="requirements" maxLength={500} defaultValue={initial.requirements ?? ''} />
      </label>
      {problem && (
        <p className="error" role="alert">
          {problem}
        </p>
      )}
      <div className="row">
        <button type="submit" disabled={busy}>
          {submitLabel}
        </button>
        <button type="button" className="secondary" onClick={onCancel}>
          取消
        </button>
      </div>
    </form>
  );
}
