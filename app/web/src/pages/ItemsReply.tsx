import { type ItemSnap, type ItemsReplyView, shanghaiDate, type TaskView } from '@pa/domain';
import { useState } from 'react';
import { daysOfItem, dayTitle, isTask, timeText } from './calendar-utils.ts';

/** A reply touching more days than this is a list grouped by day, not day views (N17). */
const MAX_DAY_VIEWS = 3;

type Entry =
  | {
      readonly kind: 'live';
      readonly task: TaskView;
      readonly mark: '新' | '已改' | null;
      readonly lines: string[];
    }
  | { readonly kind: 'struck'; readonly id: string; readonly snap: ItemSnap; readonly lines: string[] };

const snapDay = (s: ItemSnap) => shanghaiDate(new Date((s.startAt ?? s.dueAt) as string));
const entryDay = (e: Entry) => (e.kind === 'live' ? (daysOfItem(e.task)[0] ?? '') : snapDay(e.snap));

/** `10:00`, `10:00–11:40`, `全天`, `23:59` of a snapshot (where the item was when written). */
function snapTime(s: ItemSnap): string {
  if (s.startAt && s.allDay) return '全天';
  const t = (iso: string) => new Date(new Date(iso).getTime() + 8 * 3_600_000).toISOString().slice(11, 16);
  if (!s.startAt) return s.dueAt ? t(s.dueAt) : '';
  return s.dueAt && s.dueAt !== s.startAt ? `${t(s.startAt)}–${t(s.dueAt)}` : t(s.startAt);
}

/**
 * What a chat message wrote, read back from the saved rows (N17, ADR 0039): the days it touched,
 * items already there in grey, new ones marked 「新」, an overlap named in one line. An item a later
 * message changed is struck through here with 「已改 ↓」; the later reply shows only the changed
 * items, old → new. 「撤销」 removes what this message added, except items edited or ticked since.
 */
export function ItemsReply({
  r,
  onOpen,
  onUndo,
  onTick,
}: {
  r: ItemsReplyView;
  onOpen: (t: TaskView) => void;
  onUndo: (messageId: string) => Promise<void>;
  onTick: (t: TaskView) => void;
}) {
  const [busy, setBusy] = useState(false);
  const live = new Map(r.tasks.map((t) => [t.id, t]));
  const later = new Set(r.changedLater);
  const entries: Entry[] = [];
  for (const a of r.added) {
    const t = live.get(a.id);
    if (later.has(a.id)) entries.push({ kind: 'struck', id: a.id, snap: a.snap, lines: a.overlaps });
    else if (t && t.state !== 'cancelled')
      entries.push({ kind: 'live', task: t, mark: '新', lines: a.overlaps });
  }
  for (const c of r.changed) {
    const t = live.get(c.id);
    if (later.has(c.id))
      entries.push({ kind: 'struck', id: c.id, snap: c.after, lines: [c.changes.join('；')] });
    else if (t && t.state !== 'cancelled')
      entries.push({ kind: 'live', task: t, mark: '已改', lines: [c.changes.join('；')] });
  }
  const mine = new Set([...r.added, ...r.changed].map((x) => x.id));
  const days = [...new Set(entries.map(entryDay))].sort();
  const asDays = days.length <= MAX_DAY_VIEWS;
  // An edit reply shows only the changed items; a reply that added shows the day around them.
  const showOthers = r.added.length > 0 && asDays;
  // Every added item was removed (撤销, or deleted in the form): the reply says so.
  const undone = r.added.length > 0 && !entries.some((e) => e.kind === 'struck' || e.mark === '新');

  const heading = [
    r.added.length ? `已添加 ${r.added.length} 项` : '',
    r.changed.length ? `已修改 ${r.changed.length} 项` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="ir">
      <p className="ir-head">{heading}</p>
      {days.map((d) => {
        const own = entries.filter((e) => entryDay(e) === d);
        const others = showOthers
          ? r.tasks.filter((t) => !mine.has(t.id) && t.state !== 'cancelled' && daysOfItem(t).includes(d))
          : [];
        const rows = [
          ...own.map((e) => ({
            at: e.kind === 'live' ? sortKey(e.task) : (e.snap.startAt ?? e.snap.dueAt ?? ''),
            e,
          })),
          ...others.map((t) => ({
            at: sortKey(t),
            e: { kind: 'live', task: t, mark: null, lines: [] } as Entry,
          })),
        ].sort((a, b) => a.at.localeCompare(b.at));
        return (
          <div key={d} className={asDays ? 'ir-day' : 'ir-day ir-list'}>
            <div className="ir-date">{dayTitle(d)}</div>
            {rows.map(({ e }) => (
              <Row key={e.kind === 'live' ? e.task.id : `s-${e.id}`} e={e} onOpen={onOpen} onTick={onTick} />
            ))}
          </div>
        );
      })}
      {r.notes.map((n) => (
        <p key={n} className="pre ir-note">
          {n}
        </p>
      ))}
      {(entries.length > 0 || undone) && (
        <div className="ir-foot">
          <span className="muted small">{undone ? '已撤销' : '点任意一项可以修改'}</span>
          {r.undoable.length > 0 && (
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onUndo(r.messageId);
                } finally {
                  setBusy(false);
                }
              }}
            >
              撤销这 {r.undoable.length} 项
            </button>
          )}
        </div>
      )}
    </div>
  );
}

const sortKey = (t: TaskView) => (t.allDay && t.startAt ? '' : (t.startAt ?? t.dueAt ?? ''));

function Row({
  e,
  onOpen,
  onTick,
}: {
  e: Entry;
  onOpen: (t: TaskView) => void;
  onTick: (t: TaskView) => void;
}) {
  if (e.kind === 'struck') {
    return (
      <div className="ir-row">
        <span className="ir-time">{snapTime(e.snap)}</span>
        <div className="ir-body">
          <div className="ir-item struck">
            <span className="ir-title">{e.snap.title}</span>
            <span className="ir-mark grey">已改 ↓</span>
          </div>
          {e.lines.map((l) => (
            <span key={l} className="ir-line struck">
              {l}
            </span>
          ))}
        </div>
      </div>
    );
  }
  const t = e.task;
  const cls = e.mark ? ' mine' : ' other';
  return (
    <div className="ir-row">
      <span className="ir-time">
        {t.startAt ? timeText(t).split('–')[0] : timeText(t).replace('截止 ', '')}
      </span>
      <div className="ir-body">
        {isTask(t) ? (
          <div className={`ir-item task${cls}${t.state === 'completed' ? ' done' : ''}`}>
            <button
              type="button"
              className="check"
              aria-label={`完成：${t.title}`}
              aria-pressed={t.state === 'completed'}
              disabled={t.state === 'completed'}
              onClick={() => onTick(t)}
            />
            <button type="button" className="ir-open" onClick={() => onOpen(t)}>
              <span className="ir-title">{t.title}</span>
              {t.allDay && <span className="ir-sub">可改</span>}
            </button>
            {e.mark && <span className="ir-mark">{e.mark}</span>}
          </div>
        ) : (
          <button type="button" className={`ir-item event${cls}`} onClick={() => onOpen(t)}>
            <span className="ir-title">
              {t.title}
              {timeText(t).includes('–') && <span className="ir-sub"> · 到 {timeText(t).split('–')[1]}</span>}
            </span>
            {e.mark && <span className="ir-mark">{e.mark}</span>}
          </button>
        )}
        {e.lines.map((l) => (
          <span key={l} className="ir-line">
            {l}
          </span>
        ))}
      </div>
    </div>
  );
}
