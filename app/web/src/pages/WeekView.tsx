import type { TaskView } from '@pa/domain';
import { weekOf } from './calendar-utils.ts';
import { type Ghost, type GridActions, TimeGrid } from './DayView.tsx';

/**
 * The week (N17): what iPad and computer open on. Seven day columns of the same grid as the day
 * view, Monday first. A phone has no week view: seven columns are too narrow; its week strip
 * covers the week (ADR 0039, answer 7).
 */
export function WeekView({
  date,
  today,
  tasks,
  ghost,
  ...act
}: GridActions & { date: string; today: string; tasks: readonly TaskView[]; ghost: Ghost | null }) {
  return <TimeGrid days={weekOf(date)} tasks={tasks} today={today} ghost={ghost} showHeader {...act} />;
}
