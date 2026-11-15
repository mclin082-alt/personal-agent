import {
  type AttachmentView,
  alertWord,
  type GoalView,
  type LuckinOrderView,
  type MessageView,
  type ProposalView,
  precheckFiles,
  UPLOAD_ERROR_TEXT,
} from '@pa/domain';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { fetchGoals } from '../api/goals.ts';
import { fetchLuckinOrders } from '../api/luckin.ts';
import { currentSubscription } from '../api/reminders.ts';
import {
  confirmProposal,
  fetchConversation,
  rejectProposal,
  reprocessMessage,
  sendMessage,
  TaskApiError,
  taskErrorText,
  uploadMessage,
} from '../api/tasks.ts';
import { ArtifactCard } from './Artifacts.tsx';
import { ChatComposer } from './ChatComposer.tsx';
import { GoalCard } from './GoalCard.tsx';
import { LuckinCard } from './LuckinCard.tsx';
import { formatWhen, TaskForm } from './TaskForm.tsx';

const PENDING = new Set(['received', 'processing']);

export function ChatPage({
  onChanged,
  draft,
  onDraftUsed,
  openReminders,
  onGuestLimit,
}: {
  onChanged: () => void;
  /** Settings → 提醒, for the one-time prompt after the first confirmed task with a time. */
  openReminders?: () => void;
  /** Text to put into the field, e.g. from a Goals category. */
  draft?: { text: string; at: number } | null;
  /** The draft is in the field; forget it so it does not come back next visit (B13). */
  onDraftUsed?: () => void;
  /** A guest's trial is used up (ADR 0038): open the sign-up form. */
  onGuestLimit?: () => void;
}) {
  const [messages, setMessages] = useState<MessageView[]>([]);
  const [orders, setOrders] = useState<LuckinOrderView[]>([]);
  const [goals, setGoals] = useState<GoalView[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const endRef = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    try {
      const [conversation, luckin, goalList] = await Promise.all([
        fetchConversation(),
        fetchLuckinOrders().catch(() => []),
        fetchGoals().catch(() => []),
      ]);
      setMessages(conversation);
      setOrders(luckin);
      setGoals(goalList);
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

  async function submit(text: string) {
    if (!text && files.length === 0) return;
    const problem = precheckFiles(files);
    if (problem) {
      setError(UPLOAD_ERROR_TEXT[problem]);
      return;
    }
    setBusy(true);
    setNotice(null);
    let trialOver = false;
    await act(async () => {
      try {
        const r = files.length > 0 ? await uploadMessage(text, files) : await sendMessage(text);
        setFiles([]);
        if (r.duplicate) setNotice('这条消息之前已经收到过，没有重复处理。');
      } catch (err) {
        if (!(err instanceof TaskApiError && (err.code as string) === 'guest_limit')) throw err;
        trialOver = true;
      }
    });
    setBusy(false);
    if (trialOver) onGuestLimit?.();
  }

  return (
    <section className="chat-page">
      <div className="conversation" aria-live="polite">
        {messages.length === 0 && (
          <p className="muted">
            把收到的通知粘贴到这里，我会整理成任务。也可以直接说：明天下午 2 点到 2 点半 coffee
            chat、这个月想增重 1 公斤、今天有什么事、帮我写一份六级备考调研报告。
          </p>
        )}
        {messages.map((m, i) => {
          // A Luckin card belongs to the reply that follows the student's request (LK01).
          const prev = messages[i - 1];
          const order =
            m.direction === 'out' && prev ? orders.find((o) => o.messageId === prev.id) : undefined;
          // A goal plan card likewise follows the student's message it was made from (ADR 0024).
          const goal = m.direction === 'out' && prev ? goals.find((g) => g.messageId === prev.id) : undefined;
          return (
            <Bubble key={m.id} m={m} act={act}>
              {goal && (
                <GoalCard
                  goal={goal}
                  onChanged={() => {
                    void refresh();
                    onChanged();
                  }}
                />
              )}
              {order && (
                <LuckinCard
                  key={`${order.id}-${order.status}-${order.previewedAt}`}
                  order={order}
                  onChanged={onChanged}
                />
              )}
            </Bubble>
          );
        })}
        {openReminders && <ReminderNudge messages={messages} onOpen={openReminders} />}
        {waiting && <p className="muted small">正在识别…</p>}
        <div ref={endRef} />
      </div>
      {notice && <p className="muted small">{notice}</p>}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <ChatComposer
        busy={busy}
        files={files}
        setFiles={setFiles}
        setError={setError}
        empty={messages.length === 0}
        draft={draft ?? null}
        onDraftUsed={onDraftUsed}
        onSend={submit}
      />
    </section>
  );
}

function Bubble({
  m,
  act,
  children,
}: {
  m: MessageView;
  act: (fn: () => Promise<unknown>) => Promise<void>;
  children?: ReactNode;
}) {
  return (
    <div className={`bubble ${m.direction}`}>
      {m.attachments.length > 0 && <Attachments items={m.attachments} />}
      {/* A card says it all; its reply text was written when the card was made and can be out of
          date after the card is changed in chat (round 2). Only its open question is shown. */}
      {m.proposal ? (
        m.proposal.status === 'pending' && m.proposal.needsInfo && m.proposal.question ? (
          <p className="pre">{m.proposal.question}</p>
        ) : null
      ) : (
        m.text && <p className="pre">{m.text}</p>
      )}
      {m.direction === 'in' && (m.status === 'limited' || m.status === 'failed') && (
        <button type="button" className="link" onClick={() => act(() => reprocessMessage(m.id))}>
          重新识别
        </button>
      )}
      {m.proposal && <ProposalCard p={m.proposal} act={act} />}
      {m.artifact && <ArtifactCard a={m.artifact} onDeleted={() => void act(async () => undefined)} />}
      {children}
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
  superseded: '已更新，见下方新卡片',
};

function ProposalCard({ p, act }: { p: ProposalView; act: (fn: () => Promise<unknown>) => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const low = (c: number) => (c < 0.6 ? 'low' : undefined);
  // One thing, one card (chat round 2): a card replaced by a later one folds to one line.
  if (p.status === 'superseded') return <p className="muted small">已更新，见下方新卡片</p>;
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
        <dd>{p.fields.startAt ? '日程' : '待办'}</dd>
        <dt>事项</dt>
        <dd className={low(p.confidence.title)}>{p.fields.title}</dd>
        <dt>{p.fields.startAt ? '时间' : '截止'}</dt>
        <dd className={low(p.confidence.due_at)}>
          {p.fields.startAt || p.fields.dueAt ? formatWhen(p.fields) : '未定'}
        </dd>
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
        {p.fields.alertMinutes !== undefined && (p.fields.dueAt || p.fields.startAt) && (
          <>
            <dt>提醒</dt>
            <dd>{alertWord(p.fields.alertMinutes)}</dd>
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

const NUDGE_KEY = 'reminder-nudge-done';

/**
 * First-value prompt (ADR 0035 design): once the latest card is a confirmed task with a time, ask
 * once per device whether to be reminded. Never again after a tap on either button, or when this
 * device already gets reminders.
 */
function ReminderNudge({ messages, onOpen }: { messages: MessageView[]; onOpen: () => void }) {
  const [show, setShow] = useState(false);
  const last = messages.findLast((m) => m.proposal)?.proposal;
  const timed =
    !!last &&
    (last.status === 'accepted' || last.status === 'edited') &&
    !!(last.fields.dueAt || last.fields.startAt);
  useEffect(() => {
    if (!timed) return;
    let done = false;
    try {
      done = localStorage.getItem(NUDGE_KEY) === '1';
    } catch {
      // Storage blocked: show it; it costs one line.
    }
    if (done) return;
    void currentSubscription()
      .then((sub) => setShow(sub === null))
      .catch(() => setShow(true));
  }, [timed]);
  if (!show || !timed) return null;
  const close = () => {
    try {
      localStorage.setItem(NUDGE_KEY, '1');
    } catch {
      // ignore
    }
    setShow(false);
  };
  return (
    <div className="proposal reminder-nudge">
      <p className="small">要在快到时间时提醒你吗？</p>
      <div className="row">
        <button
          type="button"
          onClick={() => {
            close();
            onOpen();
          }}
        >
          开启提醒
        </button>
        <button type="button" className="secondary" onClick={close}>
          不用
        </button>
      </div>
    </div>
  );
}
