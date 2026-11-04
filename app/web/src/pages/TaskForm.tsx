import { formatShanghai, shanghaiIso, TASK_TYPES, type TaskFields, type TaskType } from '@pa/domain';
import { type FormEvent, useState } from 'react';

export const TYPE_LABEL: Record<TaskType, string> = { submit: '提交', attend: '参加', collect: '领取' };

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
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const text = (k: string) => String(f.get(k) ?? '').trim();
    setBusy(true);
    try {
      await onSubmit({
        type: text('type') as TaskType,
        title: text('title'),
        dueAt: fromLocalInput(text('dueAt')),
        location: text('location') || null,
        requirements: text('requirements') || null,
      });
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
        截止时间
        <input name="dueAt" type="datetime-local" defaultValue={toLocalInput(initial.dueAt)} />
      </label>
      <label>
        地点
        <input name="location" maxLength={120} defaultValue={initial.location ?? ''} />
      </label>
      <label>
        要求
        <input name="requirements" maxLength={500} defaultValue={initial.requirements ?? ''} />
      </label>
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
