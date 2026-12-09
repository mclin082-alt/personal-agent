import {
  changesPath,
  type EditableMemory,
  isEditableMemory,
  MEMORY_DEFAULTS,
  MEMORY_MAX_CHARS,
  MEMORY_PATHS,
  type MemoryFileView,
  type MemoryLogDay,
  type MemoryName,
  type MemoryView,
  memoryLogBody,
  PROACTIVE_PREFERENCES_MAX_CHARS,
  type ProactiveState,
} from '@pa/domain';
import { useCallback, useEffect, useState } from 'react';
import {
  deleteMemory,
  deleteMemoryLogDay,
  deleteMemoryPage,
  fetchMemories,
  fetchMemoryFiles,
  fetchMemoryLog,
  type SaveResult,
  saveMemoryFile,
  saveMemoryPage,
} from '../api/memory.ts';
import { fetchProactive, putProactiveSettings } from '../api/proactive.ts';
import { loadAssistantName } from '../assistant.ts';
import { BackIcon, DocIcon, FolderIcon } from '../Icons.tsx';

/**
 * System files (ADR 0044, ADR 0045; Muse's Library → System files): the assistant's files, the
 * ones it reads with every message, shown as files with their size and when they last changed.
 * Its own files (IDENTITY, SOUL, AGENTS) are listed with their defaults until the person changes
 * them; MEMORY.md is the memory document (ADR 0043); PROACTIVE_PREFERENCES.md is the free-text
 * line of 主动找你 (ADR 0041), for people on the list; memory/coffee.md once there is a paid order;
 * memory/YYYY-MM-DD.md, the day's note (ADR 0050); memory/changes/YYYY-MM-DD.md, the trail of
 * every change that day and where it came from (ADR 0046).
 * ADR 0048: USER.md (who the person is), memory/people and memory/groups (one page each, with an
 * index), memory/bank (every line as a claim, read only), dreams/ (the nightly reflections and the
 * synthesis).
 */

/** `log:2026-12-04` is a day of the trail; `file:<path>` a file of the other layers (ADR 0048). */
type EntryKey = MemoryName | 'proactive' | `log:${string}` | `file:${string}`;

/** A file as listed: where it is, its text (or its default), and how it is saved. */
interface Entry {
  readonly path: string;
  readonly key: EntryKey;
  readonly body: string;
  /** null: never saved (a default, or still empty). */
  readonly updatedAt: string | null;
  readonly isDefault: boolean;
  /** A file of the other layers, with what the person may do with it. */
  readonly layer?: MemoryFileView;
}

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

const PLACEHOLDERS: Partial<Record<MemoryName | 'proactive', string>> = {
  user: `例：
## 关于我
- 大三，学计算机，住学校宿舍
- 周二、周四下午有实验课`,
  memory: `例：
## 事实
- 考研复试：初试过线了，在等复试名单；只报一所，因为另一所不招调剂（12月3日）
- 驾照：科目二约在12月20日上午，还没练够（12月5日）

## 承诺
- 每周日晚上提醒你选下周去哪玩，到期末为止（12月6日）

## 偏好
- 晚上 10 点后别打扰（12月1日）`,
  agents: `例：
## 教训
- 别每次都问要不要提醒（12月3日）
- 出行时：地点写全称，带上车站或航站楼（12月3日）`,
  proactive: '例：早上只要今天最要紧的一件事；周末别来找我。',
};

const HINTS: Record<MemoryName | 'proactive', string> = {
  identity: '它叫什么。改「名字：」后面的字，界面上和对话里都会换成新名字。清空保存就回到默认。',
  soul: '它说话的样子和分寸，每次回复都照这个来。你也可以在对话里说「说话别那么正式」，它会自己改一行。清空保存就回到默认。',
  agents: '你纠正过它的做事方式，它会在这里记一条规矩，下次照做。这里可以改、删。',
  user: '关于你本人：做什么、在哪、日常习惯。助理每次聊天都会读这一份，你说过的会自己记进来；这里可以随时改、删。',
  memory:
    '这是助理的长期记忆：它从你们的对话里留下觉得值得记的事实、承诺和偏好，每次聊天都会读。它是助理的理解，可能过时。这里每一行你都可以改、删，也可以在对话里让它忘掉某件事。当天的小事记在 memory/日期.md 的笔记里，不在这里。不要写密码或身份证号。',
  proactive: '它不等你开口来找你时，按这段话来。和「设置 → 权限 → 主动找你」里是同一段。',
  coffee: '真实下单付款后，由服务器记下你常点的。只能查看或删除。',
};
const LOG_HINT =
  '这一天记忆的每一次改动：改了哪份文件、改了什么、为什么（你当时说的话，或后台整理的理由）。只能查看或删除。';
const isLog = (key: EntryKey): key is `log:${string}` => key.startsWith('log:');
const isLayer = (key: EntryKey): key is `file:${string}` => key.startsWith('file:');
/** The synthesis and a day's note may be longer than a page (ALIGNMENT_MAX_CHARS, DAILY_MAX_CHARS). */
const layerMax = (path: string) =>
  path.startsWith('dreams/') || /^memory\/\d{4}-\d{2}-\d{2}\.md$/.test(path) ? 2500 : 1500;

const maxOf = (key: MemoryName | 'proactive') =>
  key === 'proactive' ? PROACTIVE_PREFERENCES_MAX_CHARS : isEditableMemory(key) ? MEMORY_MAX_CHARS[key] : 0;

/**
 * One file, edited as a whole text (MEMORY.md, ADR 0043; the own files, ADR 0045). The assistant
 * changes one line at a time and says so in the chat; here the person sees and edits all of it.
 * A save made after the assistant changed it is refused, and the newer text is shown.
 */
function FileEditor({ entry, onSave }: { entry: Entry; onSave: (text: string) => Promise<SaveResult> }) {
  const saved = entry.body;
  const [text, setText] = useState(saved);
  const [state, setState] = useState<'idle' | 'saving' | 'error' | SaveResult>('idle');
  useEffect(() => setText(saved), [saved]);
  const dirty = text.trim() !== saved.trim();
  const key = entry.key;
  const fixed = isLayer(key) || isLog(key) ? null : key;
  const max = fixed ? maxOf(fixed) : layerMax(entry.path);
  return (
    <div className="sf-editor">
      <p className="muted small">{fixed ? HINTS[fixed] : (entry.layer?.hint ?? '')}</p>
      <textarea
        aria-label={entry.path}
        name={key}
        rows={key === 'identity' ? 6 : 20}
        maxLength={max}
        value={text}
        placeholder={fixed ? PLACEHOLDERS[fixed] : undefined}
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
                ? '助理刚改过这份文件，已换成最新的；你的改动没有保存，请再改一次。'
                : state === 'sensitive'
                  ? '没有保存：里面像是有密码、验证码、卡号或证件号。这类不记，可以写它存在哪。'
                  : `${text.length} / ${max}`}
        </span>
        <button
          type="button"
          disabled={!dirty || state === 'saving'}
          onClick={async () => {
            setState('saving');
            try {
              setState(await onSave(text));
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
  readonly entry?: Entry;
}

export function SystemFiles() {
  const [files, setFiles] = useState<MemoryView[] | null>(null);
  const [proactive, setProactive] = useState<ProactiveState | null>(null);
  const [trail, setTrail] = useState<MemoryLogDay[]>([]);
  const [layers, setLayers] = useState<MemoryFileView[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [folder, setFolder] = useState('');
  const [open, setOpen] = useState<Entry['key'] | null>(null);
  const load = useCallback(async () => {
    const [f, p, t, l] = await Promise.all([
      fetchMemories().catch(() => null),
      fetchProactive().catch(() => null),
      fetchMemoryLog().catch(() => []),
      fetchMemoryFiles().catch(() => []),
    ]);
    setTrail(t);
    setLayers(l);
    if (f) {
      setFiles(f);
      setError(null);
    } else setError('读取失败，请稍后再试。');
    setProactive(p);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const list = files ?? [];
  const fileEntry = (name: MemoryName): Entry | null => {
    const f = list.find((x) => x.name === name);
    const fallback = isEditableMemory(name) ? MEMORY_DEFAULTS[name] : undefined;
    if (!f && name === 'coffee') return null;
    return {
      path: MEMORY_PATHS[name],
      key: name,
      body: f?.body ?? fallback ?? '',
      updatedAt: f?.updatedAt ?? null,
      isDefault: !f && fallback !== undefined,
    };
  };
  // Every file the assistant reads is listed, even before anything is written.
  const shown: Entry[] = [
    ...(['agents', 'identity', 'memory', 'soul', 'user', 'coffee'] as const).flatMap(
      (n) => fileEntry(n) ?? [],
    ),
    ...(proactive?.enabled
      ? [
          {
            path: 'PROACTIVE_PREFERENCES.md',
            key: 'proactive' as const,
            body: proactive.settings.preferences,
            updatedAt: null,
            isDefault: false,
          },
        ]
      : []),
    ...trail.map((d) => ({
      path: changesPath(d.day),
      key: `log:${d.day}` as const,
      body: memoryLogBody(d),
      updatedAt: d.entries.at(-1)?.at ?? null,
      isDefault: false,
    })),
    ...layers.map((l) => ({
      path: l.path,
      key: `file:${l.path}` as const,
      body: l.body,
      updatedAt: l.updatedAt,
      isDefault: false,
      layer: l,
    })),
  ];

  const save = async (entry: Entry, text: string): Promise<SaveResult> => {
    if (isLog(entry.key)) throw new Error('read only');
    if (entry.layer) {
      if (!entry.layer.editable) throw new Error('read only');
      const r = await saveMemoryPage(entry.path, text, entry.updatedAt);
      await load();
      return r;
    }
    if (entry.key === 'proactive') {
      if (!proactive) throw new Error('proactive');
      setProactive(await putProactiveSettings({ ...proactive.settings, preferences: text.trim() }));
      return 'saved';
    }
    if (!isEditableMemory(entry.key)) throw new Error('read only');
    const key: EditableMemory = entry.key;
    const r = await saveMemoryFile(key, text, entry.updatedAt);
    await load();
    if (key === 'identity') await loadAssistantName();
    return r;
  };

  if (open) {
    const entry = shown.find((s) => s.key === open);
    if (!entry) return null;
    return (
      <div className="sf-open">
        <div className="sf-crumbs">
          <button type="button" className="icon-btn" aria-label="返回" onClick={() => setOpen(null)}>
            <BackIcon />
          </button>
          <b>{entry.path.split('/').at(-1)}</b>
          <span className="muted small">
            {entry.updatedAt
              ? `${ago(entry.updatedAt)}改过`
              : entry.isDefault
                ? '默认'
                : entry.body
                  ? ''
                  : '还是空的'}
          </span>
        </div>
        {entry.layer?.editable ? (
          <>
            <FileEditor entry={entry} onSave={(text) => save(entry, text)} />
            {entry.layer.appendix && (
              // ADR 0051: a day's 核实摘录, rendered from the claims upkeep verified; read only.
              <section className="sf-appendix-box" aria-label="核实摘录">
                <pre className="sf-read sf-appendix">{entry.layer.appendix}</pre>
              </section>
            )}
            {entry.layer.deletable && (
              <button
                type="button"
                className="secondary"
                onClick={async () => {
                  if (!window.confirm(`删除「${entry.path}」？`)) return;
                  await deleteMemoryPage(entry.path).catch(() => setError('删除失败，请稍后再试。'));
                  setOpen(null);
                  await load();
                }}
              >
                删除这一页
              </button>
            )}
          </>
        ) : entry.layer ? (
          <div className="sf-editor">
            <p className="muted small">{entry.layer.hint}</p>
            <pre className="sf-read">{entry.body}</pre>
            {entry.layer.deletable && (
              <button
                type="button"
                className="secondary"
                onClick={async () => {
                  if (!window.confirm(`删除「${entry.path}」？`)) return;
                  await deleteMemoryPage(entry.path).catch(() => setError('删除失败，请稍后再试。'));
                  setOpen(null);
                  await load();
                }}
              >
                删除
              </button>
            )}
          </div>
        ) : entry.key === 'coffee' || isLog(entry.key) ? (
          <div className="sf-editor">
            <p className="muted small">{isLog(entry.key) ? LOG_HINT : HINTS.coffee}</p>
            <pre className="sf-read">{entry.body}</pre>
            <button
              type="button"
              className="secondary"
              onClick={async () => {
                const key = entry.key;
                const log = isLog(key);
                if (
                  !window.confirm(
                    `删除「${entry.path}」？${log ? '只删这一天的记录，记忆本身不变。' : '下次需要重新告诉我。'}`,
                  )
                )
                  return;
                await (log ? deleteMemoryLogDay(key.slice(4)) : deleteMemory('coffee')).catch(() =>
                  setError('删除失败，请稍后再试。'),
                );
                setOpen(null);
                await load();
              }}
            >
              删除
            </button>
          </div>
        ) : (
          <FileEditor entry={entry} onSave={(text) => save(entry, text)} />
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
    } else rows.push({ kind: 'file', name: head, entry: s });
  }
  // Folders first, then files by name; the trail's days newest first, after the other files.
  const dayFile = (n: string) => /^\d{4}-\d{2}-\d{2}\.md$/.test(n);
  rows.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1;
    if (dayFile(a.name) !== dayFile(b.name)) return dayFile(a.name) ? 1 : -1;
    return dayFile(a.name) ? b.name.localeCompare(a.name) : a.name.localeCompare(b.name);
  });

  return (
    <div className="sf">
      <h1 className="m-title">
        {folder ? (
          <>
            <button
              type="button"
              className="icon-btn"
              aria-label="返回上一层"
              onClick={() => setFolder(folder.split('/').slice(0, -1).join('/'))}
            >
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
                        if (r.entry) setOpen(r.entry.key);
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
                <td className="muted">
                  {r.entry?.updatedAt ? ago(r.entry.updatedAt) : r.entry?.isDefault ? '默认' : ''}
                </td>
                <td className="muted">{r.entry ? sizeText(r.entry.body) : ''}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  );
}
