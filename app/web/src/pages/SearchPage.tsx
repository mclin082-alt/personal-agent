import type { ArtifactSummary, GoalView, MemoryView, TaskView } from '@pa/domain';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { fetchArtifacts } from '../api/artifacts.ts';
import { fetchGoals } from '../api/goals.ts';
import { fetchMemories } from '../api/memory.ts';
import { fetchTasks } from '../api/tasks.ts';
import { SearchIcon } from '../Icons.tsx';
import { ArtifactReader } from './Artifacts.tsx';
import { formatWhen } from './TaskForm.tsx';

/**
 * Search (ADR 0044, Muse's rail has one): one box over what the person has here: items,
 * documents, goals and the lines of MEMORY.md. Searched in the page, on data it already loads;
 * the conversation is not searched yet.
 */
interface Data {
  readonly tasks: TaskView[];
  readonly docs: ArtifactSummary[];
  readonly goals: GoalView[];
  readonly memory: MemoryView | null;
}

export function SearchPage({
  version,
  onOpenTask,
  onOpenGoals,
  onOpenMemory,
}: {
  version: number;
  onOpenTask: (id: string) => void;
  onOpenGoals: () => void;
  onOpenMemory: () => void;
}) {
  const [q, setQ] = useState('');
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState(false);
  const [doc, setDoc] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: reload when the app's data version changes
  useEffect(() => {
    Promise.all([fetchTasks(), fetchArtifacts(), fetchGoals(), fetchMemories()])
      .then(([tasks, docs, goals, files]) => {
        setData({ tasks, docs, goals, memory: files.find((f) => f.name === 'memory') ?? null });
        setError(false);
      })
      .catch(() => setError(true));
  }, [version]);
  useEffect(() => input.current?.focus(), []);

  const term = q.trim().toLowerCase();
  const has = (s: string | null | undefined) => !!s && s.toLowerCase().includes(term);
  const tasks = term
    ? (data?.tasks ?? [])
        .filter((t) => t.state !== 'cancelled' && (has(t.title) || has(t.location) || has(t.requirements)))
        .slice(0, 20)
    : [];
  const docs = term ? (data?.docs ?? []).filter((d) => has(d.title) || has(d.excerpt)) : [];
  const goals = term ? (data?.goals ?? []).filter((g) => has(g.plan.title)) : [];
  const lines = term
    ? (data?.memory?.body ?? '').split('\n').filter((l) => l.trim().startsWith('-') && has(l))
    : [];
  const none = term && data && tasks.length + docs.length + goals.length + lines.length === 0;

  return (
    <section className="m-page">
      <h1 className="m-title">搜索</h1>
      <label className="search-box">
        <SearchIcon />
        <input
          ref={input}
          type="search"
          placeholder="搜待办、文档、目标和记忆"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </label>
      {error && <p className="error small">加载失败，请稍后再试。</p>}
      {term && !data && !error && <p className="muted small">加载中…</p>}
      {none && <p className="muted small">没有找到「{q.trim()}」。</p>}
      {tasks.length > 0 && (
        <Group title="待办和日程">
          {tasks.map((t) => (
            <Hit key={t.id} title={t.title} line={formatWhen(t)} onClick={() => onOpenTask(t.id)} />
          ))}
        </Group>
      )}
      {docs.length > 0 && (
        <Group title="文档">
          {docs.map((d) => (
            <Hit key={d.id} title={d.title} line={d.excerpt} onClick={() => setDoc(d.id)} />
          ))}
        </Group>
      )}
      {goals.length > 0 && (
        <Group title="目标">
          {goals.map((g) => (
            <Hit key={g.id} title={g.plan.title} line={`到 ${g.plan.endDate}`} onClick={onOpenGoals} />
          ))}
        </Group>
      )}
      {lines.length > 0 && (
        <Group title="记忆 · MEMORY.md">
          {lines.map((l) => (
            <Hit key={l} title={l.replace(/^\s*-\s*/, '')} line="" onClick={onOpenMemory} />
          ))}
        </Group>
      )}
      {doc && <ArtifactReader id={doc} onClose={() => setDoc(null)} onDeleted={() => setDoc(null)} />}
    </section>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="idea-group">
      <h2 className="m-subtitle">{title}</h2>
      <ul className="list-plain">{children}</ul>
    </div>
  );
}

function Hit({ title, line, onClick }: { title: string; line: string; onClick: () => void }) {
  return (
    <li className="idea">
      <button type="button" className="idea-main" onClick={onClick}>
        <span className="idea-title">{title}</span>
        {line && <span className="idea-line">{line}</span>}
      </button>
    </li>
  );
}
