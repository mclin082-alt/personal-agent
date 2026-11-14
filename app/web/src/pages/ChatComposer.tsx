import { ACCEPT_ATTRIBUTE, precheckFiles, UPLOAD_ERROR_TEXT } from '@pa/domain';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { MicIcon, PlusIcon, SendIcon } from '../Icons.tsx';

/** The slice of the browser speech API we use; it has no built-in TypeScript type. */
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
}
type RecognitionCtor = new () => Recognition;

function speechCtor(): RecognitionCtor | null {
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const CHIPS = ['今天有什么事', '明天天气怎么样', '这周有什么要交的'];
const MAX_ROWS_PX = 144;

/**
 * Chat input bar (docs/design/features/chat.md): + attach, a field that grows, and a microphone that
 * becomes Send once there is text. Speech fills the field for editing and is never sent by itself.
 */
export function ChatComposer({
  busy,
  files,
  setFiles,
  setError,
  empty,
  draft,
  onDraftUsed,
  onSend,
}: {
  busy: boolean;
  files: File[];
  setFiles: (f: File[]) => void;
  setError: (e: string | null) => void;
  /** No messages yet: show suggestion chips. */
  empty: boolean;
  /** Put this text into the field (a new `at` each time) and focus it. */
  draft?: { text: string; at: number } | null;
  /** Called once the draft is in the field, so the parent forgets it. */
  onDraftUsed?: (() => void) | undefined;
  onSend: (text: string) => Promise<void>;
}) {
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const recRef = useRef<Recognition | null>(null);
  useEffect(() => {
    if (!draft) return;
    setText(draft.text);
    fieldRef.current?.focus();
    // Without this the example came back every time Chat was opened again (B13).
    onDraftUsed?.();
  }, [draft, onDraftUsed]);
  const Speech = speechCtor();

  // Grow with the text, up to about six lines.
  // biome-ignore lint/correctness/useExhaustiveDependencies: resize whenever the text changes
  useEffect(() => {
    const el = fieldRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, MAX_ROWS_PX)}px`;
  }, [text]);
  useEffect(() => () => recRef.current?.stop(), []);

  const canSend = text.trim().length > 0 || files.length > 0;

  async function send() {
    if (!canSend || busy) return;
    recRef.current?.stop();
    const t = text.trim();
    setText('');
    await onSend(t);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    // On a phone Enter is a new line (Send is the button); on a computer Enter sends.
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !coarse) {
      e.preventDefault();
      void send();
    }
  }

  function toggleMic() {
    if (!Speech) return;
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const base = text;
    const rec = new Speech();
    rec.lang = 'zh-CN';
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (e) => {
      const heard = Array.from(e.results, (r) => r[0]?.transcript ?? '').join('');
      setText(base ? `${base} ${heard}` : heard);
    };
    rec.onerror = () => {
      setListening(false);
      setError('语音识别没有成功。可以改用输入法键盘上的语音键。');
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setError(null);
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
    }
  }

  function chooseChip(label: string) {
    setText(label);
    fieldRef.current?.focus();
  }

  return (
    <div className="composer">
      {empty && (
        <div className="chips">
          {CHIPS.map((c) => (
            <button key={c} type="button" className="chip" onClick={() => chooseChip(c)}>
              {c}
            </button>
          ))}
          {!Speech && <p className="muted small chips-hint">想说话？可以用输入法键盘上的语音键。</p>}
        </div>
      )}
      {files.length > 0 && (
        <ul className="chosen">
          {files.map((f, i) => (
            <li key={`${f.name}-${f.size}-${f.lastModified}`}>
              <span>{f.name}</span>
              <button
                type="button"
                className="link"
                onClick={() => setFiles(files.filter((_, j) => j !== i))}
                aria-label={`移除 ${f.name}`}
              >
                移除
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="inputbar">
        <button
          type="button"
          className="bar-btn"
          aria-label="Attach image or PDF"
          onClick={() => fileRef.current?.click()}
        >
          <PlusIcon />
        </button>
        <textarea
          ref={fieldRef}
          id="chat-text"
          name="text"
          rows={1}
          maxLength={4000}
          value={text}
          placeholder={listening ? '在听…' : '发消息或粘贴通知'}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
        />
        {canSend || !Speech ? (
          <button
            type="button"
            className="bar-btn send"
            aria-label="Send"
            disabled={!canSend || busy}
            onClick={() => void send()}
          >
            <SendIcon />
          </button>
        ) : (
          <button
            type="button"
            className={`bar-btn${listening ? ' listening' : ''}`}
            aria-label={listening ? 'Stop listening' : 'Speak'}
            aria-pressed={listening}
            onClick={toggleMic}
          >
            <MicIcon />
          </button>
        )}
      </div>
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
    </div>
  );
}
