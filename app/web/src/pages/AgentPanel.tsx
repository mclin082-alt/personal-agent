import {
  type ArtifactSummary,
  type DashboardResponse,
  LOOK_LABELS,
  type MemoryView,
  type ProactiveState,
  type TaskView,
} from '@pa/domain';
import { useEffect, useState } from 'react';
import { fetchArtifacts } from '../api/artifacts.ts';
import { fetchMemories } from '../api/memory.ts';
import { fetchProactive } from '../api/proactive.ts';
import { useAssistantName } from '../assistant.ts';
import { Avatar, CalendarIcon, ChatIcon, CloseIcon, DocIcon, TasksIcon } from '../Icons.tsx';
import { formatWhen } from './TaskForm.tsx';

/**
 * The assistant's profile (ADR 0044, Muse's right panel in chat): its face and name, the
 * scheduled tasks it will run (the proactive looks and the next reminders), and 「今天」, what it
 * did today: proactive looks and what came of them, items and documents it wrote, memory it
 * changed. All from data the app already has; nothing here is written by the panel.
 */

const DECISION: Record<string, string> = {
  send: '发给了你',
  skip: '没打扰你',
  blocked: '拦下了',
  failed: '没做成',
  running: '正在准备',
};

const DAY = (iso: string) => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' });
const HM = (iso: string) =>
  new Date(iso).toLocaleTimeString('zh-CN', {
    timeZone: 'Asia/Shanghai',
    hour: '2-digit',
    minute: '2-digit',
  });

interface Scheduled {
  readonly key: string;
  readonly title: string;
  readonly when: string;
  readonly repeat: string;
}
interface Done {
  readonly key: string;
  readonly at: string;
  readonly title: string;
  readonly line: string;
  readonly kind: 'look' | 'item' | 'doc' | 'memory';
}

export function AgentPanel({
  dashboard,
  version,
  onClose,
}: {
  dashboard: DashboardResponse | null;
  version: number;
  onClose: () => void;
}) {
  const assistant = useAssistantName();
  const [proactive, setProactive] = useState<ProactiveState | null>(null);
  const [docs, setDocs] = useState<ArtifactSummary[]>([]);
  const [memory, setMemory] = useState<MemoryView | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: reload when the app's data version changes
  useEffect(() => {
    fetchProactive()
      .then(setProactive)
      .catch(() => setProactive(null));
    fetchArtifacts()
      .then(setDocs)
      .catch(() => setDocs([]));
    fetchMemories()
      .then((f) => setMemory(f.find((x) => x.name === 'memory') ?? null))
      .catch(() => setMemory(null));
  }, [version]);

  const today = DAY(new Date().toISOString());
  const scheduled: Scheduled[] = [];
  if (proactive?.enabled && !proactive.settings.off) {
    for (const slot of proactive.settings.looks)
      scheduled.push({
        key: slot,
        title: LOOK_LABELS[slot],
        when: proactive.lookTimes[slot] ?? '',
        repeat: '每天',
      });
    if (proactive.settings.afterConversations)
      scheduled.push({
        key: 'after',
        title: LOOK_LABELS.after_conversation,
        when: '对话安静后',
        repeat: '每次',
      });
  }
  const ahead: TaskView[] = dashboard ? [...dashboard.today, ...dashboard.upcoming] : [];
  for (const t of ahead.filter((x) => x.alertMinutes !== null).slice(0, 3))
    scheduled.push({ key: t.id, title: `提醒：${t.title}`, when: formatWhen(t), repeat: t.repeat ?? '一次' });

  const done: Done[] = [];
  for (const r of proactive?.runs ?? [])
    if (DAY(r.createdAt) === today)
      done.push({
        key: r.id,
        at: r.createdAt,
        kind: 'look',
        title: r.title ?? LOOK_LABELS[r.trigger],
        line: `${LOOK_LABELS[r.trigger]} · ${DECISION[r.decision] ?? r.decision}${r.reason ? `：${r.reason}` : ''}`,
      });
  const all: TaskView[] = dashboard
    ? [
        ...dashboard.overdue,
        ...dashboard.today,
        ...dashboard.upcoming,
        ...dashboard.noDue,
        ...dashboard.recentlyDone,
      ]
    : [];
  for (const t of all)
    if (t.sourceMessageId && DAY(t.createdAt) === today)
      done.push({
        key: t.id,
        at: t.createdAt,
        kind: 'item',
        title: `记下了：${t.title}`,
        line: t.startAt ? '放进了日历' : '放进了待办',
      });
  for (const d of docs)
    if (DAY(d.createdAt) === today)
      done.push({
        key: d.id,
        at: d.createdAt,
        kind: 'doc',
        title: `写了文档：${d.title}`,
        line: '放在资料库',
      });
  if (memory && DAY(memory.updatedAt) === today)
    done.push({
      key: 'memory',
      at: memory.updatedAt,
      kind: 'memory',
      title: '更新了记忆',
      line: 'MEMORY.md',
    });
  done.sort((a, b) => b.at.localeCompare(a.at));

  return (
    <aside className="agent-panel" aria-label={assistant}>
      <button type="button" className="icon-btn agent-close" aria-label="关闭" onClick={onClose}>
        <CloseIcon />
      </button>
      <div className="agent-id">
        <Avatar size={132} />
        <b className="agent-name">{assistant}</b>
        <span className="agent-status">
          <i aria-hidden="true" />
          在线
        </span>
      </div>

      <h3 className="agent-h">{scheduled.length} 个定时任务</h3>
      {scheduled.length === 0 && <p className="muted small">还没有。到点提醒和主动回看会出现在这里。</p>}
      <ul className="list-plain agent-list">
        {scheduled.map((s) => (
          <li key={s.key}>
            <span className="agent-icon">
              <CalendarIcon />
            </span>
            <span className="agent-text">
              <b>{s.title}</b>
              <span>{s.when}</span>
              <span className="muted">{s.repeat}</span>
            </span>
          </li>
        ))}
      </ul>

      <h3 className="agent-h">今天</h3>
      {done.length === 0 && <p className="muted small">今天还没做什么。</p>}
      <ul className="list-plain agent-list">
        {done.map((d) => (
          <li key={d.key}>
            <span className="agent-icon round">
              {d.kind === 'doc' ? <DocIcon /> : d.kind === 'look' ? <ChatIcon /> : <TasksIcon />}
            </span>
            <span className="agent-text">
              <b>{d.title}</b>
              <span className="muted">{d.line}</span>
              <span className="muted">{HM(d.at)}</span>
            </span>
          </li>
        ))}
      </ul>
    </aside>
  );
}
