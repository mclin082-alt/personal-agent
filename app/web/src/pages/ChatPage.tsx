import type { MessageView, ProposalView } from '@pa/domain';
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  confirmProposal,
  fetchConversation,
  rejectProposal,
  reprocessMessage,
  sendMessage,
  taskErrorText,
} from '../api/tasks.ts';
import { formatDue, TaskForm, TYPE_LABEL } from './TaskForm.tsx';

const PENDING = new Set(['received', 'processing']);

export function ChatPage({ onChanged }: { onChanged: () => void }) {
  const [messages, setMessages] = useState<MessageView[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    try {
      setMessages(await fetchConversation());
    } catch (err) {
      setError(taskErrorText(err));
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Poll while the worker is still understanding a message.
  const waiting = messages.some((m) => m.direction === 'in' && m.status && PENDING.has(m.status));
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => void refresh().then(onChanged), 1500);
    return () => clearInterval(t);
  }, [waiting, refresh, onChanged]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll when the message count changes
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [messages.length]);

  async function act(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(taskErrorText(err));
    }
    await refresh();
    onChanged();
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const text = String(new FormData(form).get('text') ?? '').trim();
    if (!text) return;
    setBusy(true);
    setNotice(null);
    await act(async () => {
      const r = await sendMessage(text);
      form.reset();
      if (r.duplicate) setNotice('这条通知之前已经收到过，没有重复添加。');
    });
    setBusy(false);
  }

  return (
    <section>
      <div className="conversation" aria-live="polite">
        {messages.length === 0 && (
          <p className="muted">把收到的通知粘贴或转发到这里，我会整理成任务，确认后加入列表。</p>
        )}
        {messages.map((m) => (
          <Bubble key={m.id} m={m} act={act} />
        ))}
        {waiting && <p className="muted small">正在识别…</p>}
        <div ref={endRef} />
      </div>
      {notice && <p className="muted small">{notice}</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <form className="composer" onSubmit={submit}>
        <textarea name="text" rows={3} maxLength={4000} placeholder="粘贴通知内容" required />
        <button type="submit" disabled={busy}>
          发送
        </button>
      </form>
    </section>
  );
}

function Bubble({ m, act }: { m: MessageView; act: (fn: () => Promise<unknown>) => Promise<void> }) {
  return (
    <div className={`bubble ${m.direction}`}>
      <p className="pre">{m.text}</p>
      {m.direction === 'in' && (m.status === 'limited' || m.status === 'failed') && (
        <button type="button" className="link" onClick={() => act(() => reprocessMessage(m.id))}>
          重新识别
        </button>
      )}
      {m.proposal && <ProposalCard p={m.proposal} act={act} />}
    </div>
  );
}

const STATUS_TEXT: Record<ProposalView['status'], string> = {
  pending: '',
  accepted: '已确认',
  edited: '已修改并确认',
  rejected: '已忽略',
  duplicate: '已在任务列表中',
  superseded: '已由后续消息补充',
};

function ProposalCard({ p, act }: { p: ProposalView; act: (fn: () => Promise<unknown>) => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const low = (c: number) => (c < 0.6 ? 'low' : undefined);
  if (editing) {
    return (
      <div className="proposal">
        <TaskForm
          initial={p.fields}
          submitLabel="确认"
          onCancel={() => setEditing(false)}
          onSubmit={async (fields) => {
            await act(() => confirmProposal(p.id, fields));
            setEditing(false);
          }}
        />
      </div>
    );
  }
  return (
    <div className="proposal">
      <dl>
        <dt>类型</dt>
        <dd className={low(p.confidence.type)}>{TYPE_LABEL[p.fields.type]}</dd>
        <dt>事项</dt>
        <dd className={low(p.confidence.title)}>{p.fields.title}</dd>
        <dt>截止</dt>
        <dd className={low(p.confidence.due_at)}>{formatDue(p.fields.dueAt)}</dd>
        {p.fields.location && (
          <>
            <dt>地点</dt>
            <dd>{p.fields.location}</dd>
          </>
        )}
        {p.fields.requirements && (
          <>
            <dt>要求</dt>
            <dd>{p.fields.requirements}</dd>
          </>
        )}
      </dl>
      {p.status === 'pending' ? (
        <div className="row">
          <button type="button" onClick={() => act(() => confirmProposal(p.id))}>
            {p.targetTaskId ? '确认更新' : '确认'}
          </button>
          <button type="button" className="secondary" onClick={() => setEditing(true)}>
            修改
          </button>
          <button type="button" className="secondary" onClick={() => act(() => rejectProposal(p.id))}>
            忽略
          </button>
        </div>
      ) : (
        <p className="muted small">{STATUS_TEXT[p.status]}</p>
      )}
    </div>
  );
}
