import {
  ACCEPT_ATTRIBUTE,
  type AttachmentView,
  type MessageView,
  type ProposalView,
  precheckFiles,
  UPLOAD_ERROR_TEXT,
} from '@pa/domain';
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import {
  confirmProposal,
  fetchConversation,
  rejectProposal,
  reprocessMessage,
  sendMessage,
  taskErrorText,
  uploadMessage,
} from '../api/tasks.ts';
import { formatDue, TaskForm, TYPE_LABEL } from './TaskForm.tsx';

const PENDING = new Set(['received', 'processing']);

export function ChatPage({ onChanged }: { onChanged: () => void }) {
  const [messages, setMessages] = useState<MessageView[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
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
    if (!text && files.length === 0) return;
    const problem = precheckFiles(files);
    if (problem) {
      setError(UPLOAD_ERROR_TEXT[problem]);
      return;
    }
    setBusy(true);
    setNotice(null);
    await act(async () => {
      const r = files.length > 0 ? await uploadMessage(text, files) : await sendMessage(text);
      form.reset();
      setFiles([]);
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
        <textarea name="text" rows={3} maxLength={4000} placeholder="粘贴通知内容，或添加截图 / PDF" />
        {files.length > 0 && (
          <ul className="chosen">
            {files.map((f, i) => (
              <li key={`${f.name}-${f.size}-${f.lastModified}`}>
                <span>{f.name}</span>
                <button
                  type="button"
                  className="link"
                  onClick={() => setFiles((cur) => cur.filter((_, j) => j !== i))}
                  aria-label={`移除 ${f.name}`}
                >
                  移除
                </button>
              </li>
            ))}
          </ul>
        )}
        <input
          ref={fileRef}
          type="file"
          name="files"
          accept={ACCEPT_ATTRIBUTE}
          multiple
          hidden
          onChange={(e) => {
            const picked = [...files, ...Array.from(e.currentTarget.files ?? [])];
            e.currentTarget.value = '';
            setError(null);
            const problem = precheckFiles(picked);
            if (problem) setError(UPLOAD_ERROR_TEXT[problem]);
            else setFiles(picked);
          }}
        />
        <div className="row">
          <button type="button" className="secondary" onClick={() => fileRef.current?.click()}>
            添加图片 / PDF
          </button>
          <button type="submit" disabled={busy}>
            {busy ? '发送中…' : '发送'}
          </button>
        </div>
      </form>
    </section>
  );
}

function Bubble({ m, act }: { m: MessageView; act: (fn: () => Promise<unknown>) => Promise<void> }) {
  return (
    <div className={`bubble ${m.direction}`}>
      {m.attachments.length > 0 && <Attachments items={m.attachments} />}
      {m.text && <p className="pre">{m.text}</p>}
      {m.direction === 'in' && (m.status === 'limited' || m.status === 'failed') && (
        <button type="button" className="link" onClick={() => act(() => reprocessMessage(m.id))}>
          重新识别
        </button>
      )}
      {m.proposal && <ProposalCard p={m.proposal} act={act} />}
    </div>
  );
}

function Attachments({ items }: { items: AttachmentView[] }) {
  return (
    <div className="attachments">
      {items.map((a) =>
        a.kind === 'image' ? (
          <a key={a.id} href={`/api/attachments/${a.id}`} target="_blank" rel="noreferrer">
            <img src={`/api/attachments/${a.id}`} alt={a.name} loading="lazy" />
          </a>
        ) : (
          <a key={a.id} className="file" href={`/api/attachments/${a.id}`} target="_blank" rel="noreferrer">
            PDF · {a.name}
            {a.pages ? ` · ${a.pages} 页` : ''}
          </a>
        ),
      )}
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
