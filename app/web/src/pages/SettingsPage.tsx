import { MEMORY_DOC_MAX_CHARS, type MemoryView, type MeResponse } from '@pa/domain';
import { useCallback, useEffect, useState } from 'react';
import { deleteMemory, fetchMemories, saveMemoryDocument } from '../api/memory.ts';
import { useSupportContact } from '../api/site.ts';
import { BackIcon } from '../Icons.tsx';
import { versionLabel } from '../version.ts';
import { ProactiveCard } from './ProactiveCard.tsx';
import { RemindersCard } from './RemindersCard.tsx';
import { WechatCard } from './WechatCard.tsx';

const MEMORY_PLACEHOLDER = `例：
## 关于我
- 大三，计算机专业，周一到周五上午有课

## 近况
- 这周期末周（12月3日）

## 没办完的事
- 在等导员回奖学金材料

## 偏好
- 晚上 10 点后别打扰`;

/**
 * The memory document (ADR 0043): one text the student and the assistant both edit. The
 * assistant adds or changes one line at a time and says so in the chat; here the student sees
 * and edits all of it. A save made after the assistant changed it is refused, and the newer
 * text is shown.
 */
function MemoryDocument({ doc, onSaved }: { doc: MemoryView | null; onSaved: () => Promise<void> }) {
  const saved = doc?.body ?? '';
  const [text, setText] = useState(saved);
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error' | 'changed'>('idle');
  useEffect(() => setText(saved), [saved]);
  const dirty = text.trim() !== saved.trim();
  return (
    <li className="settings-row memory-doc">
      <label htmlFor="memory-doc">
        我的记忆
        <span className="muted small settings-hint">
          助理每次聊天都会参考这一份。你说过的事它会自己记进来，也会在对话里告诉你；这里可以随时改、删。不要写密码或身份证号。
        </span>
      </label>
      <textarea
        id="memory-doc"
        name="memory"
        rows={14}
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
    </li>
  );
}

/**
 * Memory: the document (ADR 0043), then the files written from the student's own actions
 * (coffee, LK01-E03), readable and deletable.
 */
function MemoryFiles() {
  const [files, setFiles] = useState<MemoryView[]>([]);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(
    () =>
      fetchMemories()
        .then(setFiles)
        .catch(() => setError('读取失败，请稍后再试。')),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);
  const doc = files.find((f) => f.name === 'memory') ?? null;
  return (
    <>
      <MemoryDocument doc={doc} onSaved={load} />
      {files
        .filter((f) => f.name !== 'memory')
        .map((f) => (
          <li key={f.name} className="settings-row memory-file">
            <span>
              {f.title}
              <span className="muted small settings-hint pre">{f.body}</span>
            </span>
            <button
              type="button"
              className="secondary"
              onClick={async () => {
                if (!window.confirm(`删除「${f.title}」记忆？下次需要重新告诉我。`)) return;
                await deleteMemory(f.name).catch(() => setError('删除失败，请稍后再试。'));
                await load();
              }}
            >
              删除
            </button>
          </li>
        ))}
      {error && <li className="error small">{error}</li>}
    </>
  );
}

/** Settings (docs/design/features/ui.md): Memory, Connectors, Notifications, Account. */
export function SettingsPage({
  me,
  onBack,
  onLogout,
  onSignUp,
}: {
  me: MeResponse;
  onBack: () => void;
  onLogout: () => void;
  /** A guest (ADR 0038): open the sign-up form. */
  onSignUp: () => void;
}) {
  const contact = useSupportContact();
  return (
    <section>
      <div className="topbar">
        <button type="button" className="icon-btn" aria-label="Back" onClick={onBack}>
          <BackIcon />
        </button>
        <h2 className="page-title">设置</h2>
      </div>

      <h3 className="group-title">记忆</h3>
      <ul className="list-plain settings-group">
        <MemoryFiles />
      </ul>

      {!me.guest && !me.demo && (
        <>
          <h3 className="group-title">连接</h3>
          <ul className="list-plain settings-group">
            <WechatCard />
          </ul>
        </>
      )}

      {!me.guest && !me.demo && <ProactiveCard />}

      {me.guest ? (
        <>
          <h3 className="group-title">提醒</h3>
          <ul className="list-plain settings-group">
            <li className="settings-row">
              <span>
                到点提醒
                <span className="muted small settings-hint">注册后才能收到提醒，试过的内容都还在。</span>
              </span>
              <button type="button" onClick={onSignUp}>
                注册
              </button>
            </li>
          </ul>
        </>
      ) : me.demo ? null : (
        <RemindersCard />
      )}

      <h3 className="group-title">帮助</h3>
      <ul className="list-plain settings-group">
        <li className="settings-row">
          <span>
            反馈、加额度、删除数据
            <span className="muted small settings-hint">
              {contact ? `联系我们：${contact}` : '在小红书群里联系我们'}
            </span>
          </span>
        </li>
      </ul>

      <h3 className="group-title">账号</h3>
      <ul className="list-plain settings-group">
        <li className="settings-row">
          {me.guest ? (
            <>
              <span>
                试用中（未注册）
                <span className="muted small settings-hint">7 天内不注册，试用内容会自动删除。</span>
              </span>
              <button type="button" onClick={onSignUp}>
                注册
              </button>
            </>
          ) : (
            <span>{me.displayName ?? me.loginIdentifier}</span>
          )}
        </li>
      </ul>
      <button
        type="button"
        className="secondary signout"
        onClick={() => {
          if (me.guest && !window.confirm('退出后试用内容就找不回来了。确定退出？')) return;
          onLogout();
        }}
      >
        {me.guest ? '退出试用' : '退出登录'}
      </button>
      <p className="muted small app-version">版本 {versionLabel()}</p>
    </section>
  );
}
