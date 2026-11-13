import type { DashboardResponse, UsageResponse } from '@pa/domain';
import { useEffect, useState } from 'react';
import { CalendarIcon, ListIcon } from '../Icons.tsx';
import { CalendarPage } from './CalendarPage.tsx';
import { DashboardPage } from './DashboardPage.tsx';
import { GoalsSection } from './GoalsSection.tsx';

/**
 * Tasks tab: the to-do list, starting with the goals being tracked (B05), and a list / calendar
 * toggle. The Scheduled placeholder was removed (owner, 2026-11-12): nothing unbuilt is shown.
 */
export function TasksPage({
  dashboard,
  usage,
  version,
  onChanged,
  openChat,
  startInChat,
  focusTaskId = null,
}: {
  dashboard: DashboardResponse | null;
  usage: UsageResponse | null;
  version: number;
  onChanged: () => void;
  openChat: () => void;
  /** Open chat with this text in the field (a goal category). */
  startInChat: (text: string) => void;
  /** A task opened from a reminder (B20): the list view shows it expanded. */
  focusTaskId?: string | null;
}) {
  const [calendar, setCalendar] = useState(false);
  // Switch to the list when a reminder opens a task.
  useEffect(() => {
    if (focusTaskId) setCalendar(false);
  }, [focusTaskId]);
  return (
    <section>
      <div className="topbar">
        <h2 className="page-title">待办</h2>
        <button
          type="button"
          className="icon-btn"
          aria-label={calendar ? 'List view' : 'Calendar view'}
          onClick={() => setCalendar((v) => !v)}
        >
          {calendar ? <ListIcon /> : <CalendarIcon />}
        </button>
      </div>
      {calendar ? (
        <CalendarPage version={version} onChanged={onChanged} />
      ) : (
        <>
          <GoalsSection version={version} onChanged={onChanged} startInChat={startInChat} />
          <DashboardPage
            data={dashboard}
            usage={usage}
            onChanged={onChanged}
            openChat={openChat}
            focusTaskId={focusTaskId}
          />
        </>
      )}
    </section>
  );
}
