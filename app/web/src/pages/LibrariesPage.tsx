import type { ArtifactSummary, AttachmentListItem } from '@pa/domain';
import { useCallback, useEffect, useState } from 'react';
import { fetchArtifacts } from '../api/artifacts.ts';
import { attachmentUrl, fetchAttachments } from '../api/attachments.ts';
import { CloseIcon, DocIcon, FolderIcon, ImageIcon, PlusIcon, SearchIcon } from '../Icons.tsx';
import { ArtifactReader } from './Artifacts.tsx';
import { ago, SystemFiles } from './SystemFiles.tsx';

const NEW_TEXT = '帮我写一份';
const TRY_TEXT = '帮我调研一下今年英语六级怎么备考，整理成一份报告';

export type LibraryView = 'documents' | 'images' | 'system';

/**
 * Library (ADR 0044, Muse's Library): a side list (search; 文件 → 文档; 媒体 → 图片; 系统文件
 * at the bottom) and the chosen view. Documents are a wall of cards, a preview on top and the
 * name under it; 图片 are the pictures sent in chat; 系统文件 are the assistant's own files.
 * Muse's Spaces, videos and podcasts are not here: we keep none of them (speech becomes text in
 * the browser and is not stored), and nothing unbuilt is shown.
 */
export function LibrariesPage({
  version,
  onTry,
  start = 'documents',
}: {
  version: number;
  onTry: (text: string) => void;
  start?: LibraryView;
}) {
  const [view, setView] = useState<LibraryView>(start);
  const [query, setQuery] = useState('');
  useEffect(() => setView(start), [start]);
  return (
    <section className="lib">
      <nav className="lib-side" aria-label="资料库">
        <label className="lib-search">
          <SearchIcon />
          <input
            type="search"
            placeholder="搜索"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setView('documents');
            }}
          />
        </label>
        <p className="lib-side-title">文件</p>
        <button
          type="button"
          className="lib-side-item"
          aria-current={view === 'documents'}
          onClick={() => setView('documents')}
        >
          <DocIcon />
          文档
        </button>
        <p className="lib-side-title">媒体</p>
        <button
          type="button"
          className="lib-side-item"
          aria-current={view === 'images'}
          onClick={() => setView('images')}
        >
          <ImageIcon />
          图片
        </button>
        <button
          type="button"
          className="lib-side-item lib-side-system"
          aria-current={view === 'system'}
          onClick={() => setView('system')}
        >
          <FolderIcon />
          系统文件
        </button>
      </nav>
      <div className="lib-main">
        {view === 'documents' && <Documents version={version} onTry={onTry} query={query} />}
        {view === 'images' && <Images version={version} />}
        {view === 'system' && <SystemFiles />}
      </div>
    </section>
  );
}

function Documents({
  version,
  onTry,
  query,
}: {
  version: number;
  onTry: (t: string) => void;
  query: string;
}) {
  const [items, setItems] = useState<ArtifactSummary[] | null>(null);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(() => {
    fetchArtifacts()
      .then((a) => {
        setItems(a);
        setError(false);
      })
      .catch(() => setError(true));
  }, []);
  // biome-ignore lint/correctness/useExhaustiveDependencies: reload when the app's data version changes
  useEffect(load, [load, version]);
  const q = query.trim();
  const shown = (items ?? []).filter((a) => !q || a.title.includes(q) || a.excerpt.includes(q));

  return (
    <div className="m-page wide">
      <div className="m-head">
        <h1 className="m-title">文档</h1>
        <button type="button" className="m-primary" onClick={() => onTry(NEW_TEXT)}>
          <PlusIcon />
          新建文档
        </button>
      </div>
      {error && <p className="error">加载失败，请稍后再试。</p>}
      {items && items.length === 0 && (
        <div className="empty-library">
          <p>还没有文档。在聊天里说「帮我写一份…」或「帮我调研一下…」，写好的会出现在这里。</p>
          <button type="button" className="try-card" onClick={() => onTry(TRY_TEXT)}>
            <span className="try-label">试试</span>
            <span className="try-text">{TRY_TEXT}</span>
          </button>
        </div>
      )}
      {items && items.length > 0 && (
        <>
          <h2 className="m-subtitle">{q ? `搜索「${q}」` : '最近'}</h2>
          {shown.length === 0 && <p className="muted small">没有找到。</p>}
          <ul className="list-plain doc-grid">
            {shown.map((a) => (
              <li key={a.id}>
                <button type="button" className="doc-card" onClick={() => setOpen(a.id)}>
                  <span className="doc-preview">
                    <span className="doc-preview-title">{a.title}</span>
                    <span className="doc-preview-text">{a.excerpt}</span>
                  </span>
                  <span className="doc-foot">
                    <span className="doc-foot-icon">
                      <DocIcon />
                    </span>
                    <span className="doc-foot-text">
                      <span className="doc-name">{a.title}</span>
                      <span className="doc-meta">文本 · {ago(a.updatedAt)}</span>
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {open && (
        <ArtifactReader
          id={open}
          onClose={() => setOpen(null)}
          onDeleted={() => {
            setOpen(null);
            load();
          }}
        />
      )}
    </div>
  );
}

/** 图片: every picture sent in chat, newest first; tapping one shows it whole. */
function Images({ version }: { version: number }) {
  const [items, setItems] = useState<AttachmentListItem[] | null>(null);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState<AttachmentListItem | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: reload when the app's data version changes
  useEffect(() => {
    fetchAttachments()
      .then((a) => {
        setItems(a.filter((x) => x.kind === 'image'));
        setError(false);
      })
      .catch(() => setError(true));
  }, [version]);
  return (
    <div className="m-page wide">
      <h1 className="m-title">图片</h1>
      {error && <p className="error">加载失败，请稍后再试。</p>}
      {items && items.length === 0 && (
        <p className="muted">还没有图片。在聊天里发通知截图、海报或票据，会出现在这里。</p>
      )}
      {items && items.length > 0 && (
        <>
          <h2 className="m-subtitle">最近</h2>
          <ul className="list-plain img-grid">
            {items.map((a) => (
              <li key={a.id}>
                <button type="button" className="img-card" onClick={() => setOpen(a)}>
                  <img src={attachmentUrl(a.id)} alt={a.name} loading="lazy" />
                  <span className="doc-meta">{ago(a.createdAt)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {open && (
        <div className="img-view" role="dialog" aria-modal="true" aria-label={open.name}>
          <button
            type="button"
            className="icon-btn img-close"
            aria-label="关闭"
            onClick={() => setOpen(null)}
          >
            <CloseIcon />
          </button>
          <img src={attachmentUrl(open.id)} alt={open.name} />
        </div>
      )}
    </div>
  );
}
