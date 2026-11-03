"""Add a native message composer to the inspected Hermes dashboard revision.

Run against a source checkout, then build a separate dashboard artifact. This
does not change authentication, start services, or select the deployed artifact.
"""
from pathlib import Path
import sys


def patch(source: str) -> str:
    if 'aria-label="Message to Hermes"' in source:
        raise ValueError("Mobile composer already present")
    state_anchor = '  const wsRef = useRef<WebSocket | null>(null);'
    host_anchor = '''            className="hermes-chat-xterm-host min-h-0 min-w-0 flex-1"
          />'''
    if source.count(state_anchor) != 1 or source.count(host_anchor) != 1:
        raise ValueError("Unexpected ChatPage source; refusing to patch")
    source = source.replace(state_anchor, state_anchor + '''
  // Native input bypasses terminal soft-keyboard/IME event handling on phones.
  const [messageDraft, setMessageDraft] = useState("");
  const [composerError, setComposerError] = useState("");
''', 1)
    return source.replace(host_anchor, host_anchor + '''

          <form
            className="flex shrink-0 flex-col gap-2 border-t border-current/20 pt-2"
            aria-label="Send a message to Hermes"
            onSubmit={(event) => {
              event.preventDefault();
              const socket = wsRef.current;
              if (!messageDraft.trim()) return;
              if (!socket || socket.readyState !== WebSocket.OPEN ||
                  shouldBlockPtyInput(ptyStateRef.current)) {
                setComposerError("Chat is connecting. Your message is still here; try Send when ready.");
                return;
              }
              // Bracketed paste preserves multiline text as one draft. Strip
              // terminal control bytes from this plain-text composer.
              const text = messageDraft.replace(/[\\x00-\\x08\\x0b-\\x1f\\x7f]/g, "");
              try {
                socket.send("\\x1b[200~" + text + "\\x1b[201~" + "\\r");
                setMessageDraft("");
                setComposerError("");
              } catch {
                setComposerError("Message could not be sent. Your text is still here.");
              }
            }}
          >
            <label className="text-xs" htmlFor="hermes-message">Message</label>
            <div className="flex items-end gap-2">
              <textarea
                id="hermes-message"
                aria-label="Message to Hermes"
                placeholder="Type a message here"
                rows={2}
                className="min-w-0 flex-1 rounded border border-current/30 bg-black/20 p-2 text-base text-inherit"
                value={messageDraft}
                onChange={(event) => setMessageDraft(event.target.value)}
              />
              <button type="submit"
                className="shrink-0 rounded border border-current/40 px-4 py-3 disabled:opacity-40"
                disabled={!messageDraft.trim() || ptyState !== "open"}
              >Send</button>
            </div>
            {composerError && <p role="alert" className="text-xs">{composerError}</p>}
          </form>
''', 1)


if __name__ == "__main__":
    path = Path(sys.argv[1]) / "web/src/pages/ChatPage.tsx"
    original = path.read_text()
    updated = patch(original)
    backup = path.with_suffix(".tsx.before-mobile-composer")
    if backup.exists():
        raise SystemExit("Backup already exists; inspect before proceeding")
    backup.write_text(original)
    path.write_text(updated)
    print("Native composer patched; original source retained beside ChatPage.tsx")
