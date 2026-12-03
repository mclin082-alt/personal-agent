import type { ArtifactSummary, ProactiveRunView } from '@pa/domain';
import { useEffect, useState } from 'react';
import { fetchArtifacts } from '../api/artifacts.ts';
import { fetchProactive, sendProactiveFeedback } from '../api/proactive.ts';
import { useAssistantName } from '../assistant.ts';
import { Avatar, ChatIcon, HeartIcon } from '../Icons.tsx';
import { ArtifactReader } from './Artifacts.tsx';
import { Markdown } from './Markdown.tsx';
import { ago } from './SystemFiles.tsx';

/**
 * 动态 (ADR 0044, Muse's Feed): what the assistant brought without being asked, newest first.
 * Today that is the messages the proactive loop sent (ADR 0041) and the documents it wrote. Each
 * post has ♡ (for a proactive message it is the same 「有用」 as in chat) and 讨论, which opens
 * Chat about it. Muse also posts news found for the person's interests; that comes with the
 * inside work, not here.
 */
type Post =
  | { readonly kind: 'look'; readonly at: string; readonly run: ProactiveRunView }
  | { readonly kind: 'doc'; readonly at: string; readonly doc: ArtifactSummary };

export function FeedPage({ version, onDiscuss }: { version: number; onDiscuss: (text: string) => void }) {
  const assistant = useAssistantName();
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [liked, setLiked] = useState<Set<string>>(new Set());

  // biome-ignore lint/correctness/useExhaustiveDependencies: reload when the app's data version changes
  useEffect(() => {
    Promise.all([fetchProactive().catch(() => null), fetchArtifacts()])
      .then(([p, docs]) => {
        const looks: Post[] = (p?.runs ?? [])
          .filter((r) => r.decision === 'send' && r.body)
          .map((r) => ({ kind: 'look', at: r.createdAt, run: r }));
        const written: Post[] = docs.map((d) => ({ kind: 'doc', at: d.createdAt, doc: d }));
        setPosts([...looks, ...written].sort((a, b) => b.at.localeCompare(a.at)));
        setLiked(new Set((p?.runs ?? []).filter((r) => r.feedback === 'useful').map((r) => r.id)));
        setError(false);
      })
      .catch(() => setError(true));
  }, [version]);

  return (
    <section className="m-page feed">
      <h1 className="m-title">动态</h1>
      {error && <p className="error small">加载失败，请稍后再试。</p>}
      {posts && posts.length === 0 && (
        <p className="muted">还没有动态。我主动为你准备的东西、替你写好的文档，会出现在这里。</p>
      )}
      <ul className="list-plain feed-list">
        {(posts ?? []).map((p) => {
          const id = p.kind === 'look' ? p.run.id : p.doc.id;
          const title = p.kind === 'look' ? (p.run.title ?? '主动来找你') : p.doc.title;
          return (
            <li key={id} className="post">
              <div className="post-head">
                <Avatar size={36} />
                <span className="post-who">
                  <b>{title}</b>
                  <span className="muted small">
                    {assistant} · {p.kind === 'look' ? '主动来找你' : '写了一份文档'}
                  </span>
                </span>
                <span className="muted small post-time">{ago(p.at)}</span>
              </div>
              {p.kind === 'look' ? (
                <div className="post-body">
                  <Markdown text={p.run.body ?? ''} />
                </div>
              ) : (
                <button type="button" className="post-doc" onClick={() => setOpen(p.doc.id)}>
                  <span className="doc-preview">
                    <span className="doc-preview-title">{p.doc.title}</span>
                    <span className="doc-preview-text">{p.doc.excerpt}</span>
                  </span>
                </button>
              )}
              <div className="post-actions">
                {p.kind === 'look' && (
                  <button
                    type="button"
                    className={`post-act${liked.has(id) ? ' on' : ''}`}
                    aria-label="有用"
                    aria-pressed={liked.has(id)}
                    onClick={() => {
                      if (liked.has(id)) return;
                      setLiked(new Set([...liked, id]));
                      void sendProactiveFeedback(id, 'useful').catch(() => undefined);
                    }}
                  >
                    <HeartIcon filled={liked.has(id)} />
                  </button>
                )}
                <button type="button" className="post-act" onClick={() => onDiscuss(`关于「${title}」：`)}>
                  <ChatIcon />
                  讨论
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {open && <ArtifactReader id={open} onClose={() => setOpen(null)} onDeleted={() => setOpen(null)} />}
    </section>
  );
}
