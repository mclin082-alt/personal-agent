import type { DashboardResponse, UsageResponse } from '@pa/domain';
import { useState } from 'react';
import { CalendarIcon, ListIcon } from '../Icons.tsx';
import { CalendarPage } from './CalendarPage.tsx';
import { DashboardPage } from './DashboardPage.tsx';
import { GoalsSection } from './GoalsSection.tsx';

/**
 * Tasks tab: To-do (built) and Scheduled (placeholder), with a list / calendar toggle. The to-do
 * list starts with the goals being tracked (B05).
 */
export function TasksPage({
  dashboard,
  usage,
  version,
  onChanged,
  openChat,
  startInChat,
}: {
  dashboard: DashboardResponse | null;
  usage: UsageResponse | null;
  version: number;
  onChanged: () => void;
  openChat: () => void;
  /** Open chat with this text in the field (a goal category). */
  startInChat: (text: string) => void;
}) {
  const [kind, setKind] = useState<'todo' | 'scheduled'>('todo');
  const [calendar, setCalendar] = useState(false);
  return (
    <section>
      <div className="topbar">
        <div className="segmented" role="tablist">
          <button type="button" role="tab" aria-selected={kind === 'todo'} onClick={() => setKind('todo')}>
            待办
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={kind === 'scheduled'}
            onClick={() => setKind('scheduled')}
          >
            定时
          </button>
        </div>
        {kind === 'todo' && (
          <button
            type="button"
            className="icon-btn"
            aria-label={calendar ? 'List view' : 'Calendar view'}
            onClick={() => setCalendar((v) => !v)}
          >
            {calendar ? <ListIcon /> : <CalendarIcon />}
          </button>
        )}
      </div>
      {kind === 'scheduled' ? (
        <div className="sample-card">
          <span className="badge">Coming soon</span>
          <p className="sample-title">定时任务</p>
          <p className="muted small">
            例如每天 8:00 的待办早报。网页版暂时不能主动联系你，需要微信或推送渠道后开放。
          </p>
        </div>
      ) : calendar ? (
        <CalendarPage version={version} onChanged={onChanged} />
      ) : (
        <>
          <GoalsSection version={version} onChanged={onChanged} startInChat={startInChat} />
          <DashboardPage data={dashboard} usage={usage} onChanged={onChanged} openChat={openChat} />
        </>
      )}
    </section>
  );
}
