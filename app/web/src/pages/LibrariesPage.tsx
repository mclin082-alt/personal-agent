import type { ArtifactSummary } from '@pa/domain';
import { useCallback, useEffect, useState } from 'react';
import { fetchArtifacts } from '../api/artifacts.ts';
import { ArtifactCard } from './Artifacts.tsx';

const TRY_TEXT = '帮我调研一下今年英语六级怎么备考，整理成一份报告';

/** Libraries: documents the assistant wrote, newest first; each opens in a reader with downloads. */
export function LibrariesPage({ version, onTry }: { version: number; onTry: (text: string) => void }) {
  const [items, setItems] = useState<ArtifactSummary[] | null>(null);
  const [error, setError] = useState(false);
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

  return (
    <section>
      <h2 className="page-title">Libraries</h2>
      <p className="muted small">助理写好的报告和文档都在这里，可以在线看，也可以下载 Word 或 PDF。</p>
      {error && <p className="error">加载失败，请稍后再试。</p>}
      {items && items.length === 0 && (
        <div className="empty-library">
          <p>还没有文档。在聊天里说「帮我写一份…」或「帮我调研一下…」，写好的报告会出现在这里。</p>
          <button type="button" className="try-card" onClick={() => onTry(TRY_TEXT)}>
            <span className="try-label">试试</span>
            <span className="try-text">{TRY_TEXT}</span>
          </button>
        </div>
      )}
      {items && items.length > 0 && (
        <ul className="list-plain">
          {items.map((a) => (
            <li key={a.id}>
              <ArtifactCard a={a} onDeleted={load} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
