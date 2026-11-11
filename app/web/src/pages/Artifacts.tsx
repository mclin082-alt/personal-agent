import type { ArtifactSummary, ArtifactView } from '@pa/domain';
import { useEffect, useState } from 'react';
import { deleteArtifact, downloadUrl, fetchArtifact } from '../api/artifacts.ts';
import { Markdown } from './Markdown.tsx';

/**
 * Libraries documents in the app: a card (in chat and in the Libraries list) that opens a
 * full-screen reader with Word / PDF / Markdown downloads.
 */

export function formatDay(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric' });
}

function Downloads({ id }: { id: string }) {
  return (
    <div className="artifact-downloads">
      <a className="dl" href={downloadUrl(id, 'docx')} download>
        Word
      </a>
      <a className="dl" href={downloadUrl(id, 'pdf')} download>
        PDF
      </a>
      <a className="dl" href={downloadUrl(id, 'md')} download>
        Markdown
      </a>
    </div>
  );
}

export function ArtifactCard({
  a,
  onDeleted,
}: {
  a: ArtifactSummary;
  /** Called after the student deleted the document in the reader. */
  onDeleted?: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="artifact-card">
      <button type="button" className="artifact-open" onClick={() => setOpen(true)}>
        <span className="artifact-kind">报告 · {formatDay(a.createdAt)}</span>
        <span className="artifact-title">{a.title}</span>
        {a.excerpt && <span className="artifact-excerpt">{a.excerpt}</span>}
      </button>
      <Downloads id={a.id} />
      {open && (
        <ArtifactReader
          id={a.id}
          onClose={() => setOpen(false)}
          onDeleted={() => {
            setOpen(false);
            onDeleted?.();
          }}
        />
      )}
    </div>
  );
}

export function ArtifactReader({
  id,
  onClose,
  onDeleted,
}: {
  id: string;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [doc, setDoc] = useState<ArtifactView | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetchArtifact(id)
      .then(setDoc)
      .catch((e: Error) =>
        setError(e.message === 'not_found' ? '这份文档已删除。' : '加载失败，请稍后再试。'),
      );
  }, [id]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  async function remove() {
    if (!window.confirm('删除这份文档？删除后无法恢复。')) return;
    try {
      await deleteArtifact(id);
      onDeleted();
    } catch {
      setError('删除失败，请稍后再试。');
    }
  }

  return (
    <div className="reader" role="dialog" aria-modal="true" aria-label={doc?.title ?? '文档'}>
      <div className="reader-bar">
        <button type="button" className="link" onClick={onClose}>
          ‹ 返回
        </button>
        <span className="reader-title">{doc?.title ?? ''}</span>
      </div>
      <div className="reader-body">
        {error && <p className="error">{error}</p>}
        {!doc && !error && <p className="muted">加载中…</p>}
        {doc && <Markdown text={doc.body} />}
      </div>
      {doc && (
        <div className="reader-foot">
          <Downloads id={id} />
          <button type="button" className="link danger" onClick={remove}>
            删除
          </button>
        </div>
      )}
    </div>
  );
}
