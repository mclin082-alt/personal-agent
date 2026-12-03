import { MEMORY_DOC_MAX_CHARS, type MemoryName, type MemoryView } from '@pa/domain';
import { useCallback, useEffect, useState } from 'react';
import { deleteMemory, fetchMemories, saveMemoryDocument } from '../api/memory.ts';
import { BackIcon, DocIcon, FolderIcon } from '../Icons.tsx';

/**
 * System files (ADR 0044, Muse's Library → System files): the assistant's own files, the ones it
 * reads with every message, shown as files with their size and when they last changed. Only
 * files that exist are listed: today 我的记忆 (MEMORY.md, ADR 0043) and the coffee file. The
 * folder names follow Muse's layout (memory/ for files written from the person's own actions).
 */

/** Where each memory file sits in the tree. */
const PATHS: Record<MemoryName, string> = {
  memory: 'MEMORY.md',
  coffee: 'memory/coffee.md',
};

/** Muse's 「28m」「23h」「Fri」「Nov 20」, in Chinese. */
export function ago(iso: string, now = Date.now()): string {
  const t = new Date(iso).getTime();
  const min = Math.floor((now - t) / 60_000);
  if (min < 1) return '刚刚';
  if (min < 60) return `${min} 分钟前`;
  if (min < 24 * 60) return `${Math.floor(min / 60)} 小时前`;
  const d = new Date(iso);
  if (min < 7 * 24 * 60)
    return d.toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai', weekday: 'short' });
  return d.toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai', month: 'long', day: 'numeric' });
}

export function sizeText(text: string): string {
  const bytes = new TextEncoder().encode(text).length;
  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
}

const MEMORY_PLACEHOLDER = `例：
## 关于我
- 在成都，做产品，周一到周五白天上班

## 近况
- 这周在准备面试（12月3日）

## 没办完的事
- 在等对方回复面试时间

## 偏好
- 晚上 10 点后别打扰`;

/**
 * MEMORY.md (ADR 0043): one text the person and the assistant both edit. The assistant adds or
 * changes one line at a time and says so in the chat; here the person sees and edits all of it.
 * A save made after the assistant changed it is refused, and the newer text is shown.
 */
function MemoryEditor({ doc, onSaved }: { doc: MemoryView | null; onSaved: () => Promise<void> }) {
  const saved = doc?.body ?? '';
  const [text, setText] = useState(saved);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error' | 'changed'>('idle');
  useEffect(() => setText(saved), [saved]);
  const dirty = text.trim() !== saved.trim();
  return (
    <div className="sf-editor">
      <p className="muted small">
        助理每次聊天都会读这一份。你说过的事它会自己记进来，也会在对话里告诉你；这里可以随时改、删。不要写密码或身份证号。
      </p>
      <textarea
        aria-label="MEMORY.md"
        name="memory"
        rows={20}
        maxLength={MEMORY_DOC_MAX_CHARS}
        value={text}
        placeholder={MEMORY_PLACEHOLDER}
        onChange={(e) => {
          setText(e.target.value);
          setState('idle');
        }}
      />
      <div className="memory-doc-actions">
        <span className="muted small">
          {state === 'saved'
            ? '已保存'
            : state === 'error'
              ? '保存失败，请稍后再试。'
              : state === 'changed'
                ? '助理刚改过记忆，已换成最新的一份；你的改动没有保存，请再改一次。'
                : `${text.length} / ${MEMORY_DOC_MAX_CHARS}`}
        </span>
        <button
          type="button"
          disabled={!dirty || state === 'saving'}
          onClick={async () => {
            setState('saving');
            try {
              const r = await saveMemoryDocument(text, doc?.updatedAt ?? null);
              await onSaved();
              if (r === 'changed')
                setText((await fetchMemories()).find((f) => f.name === 'memory')?.body ?? '');
              setState(r);
            } catch {
              setState('error');
            }
          }}
        >
          保存
        </button>
      </div>
    </div>
  );
}

interface Row {
  readonly kind: 'folder' | 'file';
  readonly name: string;
  readonly file?: MemoryView;
}

export function SystemFiles() {
  const [files, setFiles] = useState<MemoryView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [folder, setFolder] = useState('');
  const [open, setOpen] = useState<MemoryName | null>(null);
  const load = useCallback(
    () =>
      fetchMemories()
        .then((f) => {
          setFiles(f);
          setError(null);
        })
        .catch(() => setError('读取失败，请稍后再试。')),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);

  const list = files ?? [];
  // MEMORY.md is listed even before anything is written: it is where the person starts.
  const memory = list.find((f) => f.name === 'memory') ?? null;
  const shown: { path: string; file: MemoryView | null; name: MemoryName }[] = [
    { path: PATHS.memory, file: memory, name: 'memory' },
    ...list.filter((f) => f.name !== 'memory').map((f) => ({ path: PATHS[f.name], file: f, name: f.name })),
  ];

  if (open) {
    const entry = shown.find((s) => s.name === open);
    const path = PATHS[open];
    return (
      <div className="sf-open">
        <div className="sf-crumbs">
          <button type="button" className="icon-btn" aria-label="返回" onClick={() => setOpen(null)}>
            <BackIcon />
          </button>
          <b>{path.split('/').at(-1)}</b>
          <span className="muted small">{entry?.file ? `${ago(entry.file.updatedAt)}改过` : '还是空的'}</span>
        </div>
        {open === 'memory' ? (
          <MemoryEditor doc={memory} onSaved={load} />
        ) : (
          <div className="sf-editor">
            <p className="muted small">真实下单付款后，由服务器记下你常点的。只能查看或删除。</p>
            <pre className="sf-read">{entry?.file?.body ?? ''}</pre>
            <button
              type="button"
              className="secondary"
              onClick={async () => {
                if (!window.confirm(`删除「${entry?.file?.title ?? path}」？下次需要重新告诉我。`)) return;
                await deleteMemory(open).catch(() => setError('删除失败，请稍后再试。'));
                setOpen(null);
                await load();
              }}
            >
              删除
            </button>
          </div>
        )}
        {error && <p className="error small">{error}</p>}
      </div>
    );
  }

  const prefix = folder ? `${folder}/` : '';
  const here = shown.filter((s) => s.path.startsWith(prefix));
  const rows: Row[] = [];
  for (const s of here) {
    const rest = s.path.slice(prefix.length);
    const [head, ...tail] = rest.split('/');
    if (!head) continue;
    if (tail.length > 0) {
      if (!rows.some((r) => r.kind === 'folder' && r.name === head))
        rows.push({ kind: 'folder', name: head });
    } else rows.push({ kind: 'file', name: head, ...(s.file ? { file: s.file } : {}) });
  }
  rows.sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'folder' ? -1 : 1));

  return (
    <div className="sf">
      <h1 className="m-title">
        {folder ? (
          <>
            <button type="button" className="icon-btn" aria-label="返回上一层" onClick={() => setFolder('')}>
              <BackIcon />
            </button>
            {folder}
          </>
        ) : (
          '系统文件'
        )}
      </h1>
      {error && <p className="error small">{error}</p>}
      <table className="sf-table">
        <thead>
          <tr>
            <th>名称</th>
            <th>类型</th>
            <th>最后修改</th>
            <th>大小</th>
          </tr>
        </thead>
        <tbody>
          {files === null && !error && (
            <tr>
              <td colSpan={4} className="muted">
                加载中…
              </td>
            </tr>
          )}
          {files !== null &&
            rows.map((r) => (
              <tr key={`${r.kind}:${r.name}`}>
                <td>
                  <button
                    type="button"
                    className="sf-name"
                    onClick={() => {
                      if (r.kind === 'folder') setFolder(prefix + r.name);
                      else {
                        const s = here.find((x) => x.path === prefix + r.name);
                        if (s) setOpen(s.name);
                      }
                    }}
                  >
                    <span className={`sf-icon ${r.kind}`}>
                      {r.kind === 'folder' ? <FolderIcon /> : <DocIcon />}
                    </span>
                    {r.name}
                  </button>
                </td>
                <td className="muted">{r.kind === 'folder' ? '文件夹' : '文本'}</td>
                <td className="muted">{r.file ? ago(r.file.updatedAt) : ''}</td>
                <td className="muted">{r.file ? sizeText(r.file.body) : r.kind === 'file' ? '0 B' : ''}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
