import { alertWord } from '@pa/domain';

/** When to notify (ADR 0035 round 2): an ordinary field, like Apple's "Alert" row. null = off. */
const CHOICES: readonly (number | null)[] = [0, 5, 10, 15, 30, 60, 120, 1440, 2880, null];

/**
 * One alert row. `allowDefault`: a new item may leave the first alert to the student's default.
 * The second alert (N17) shows 「无」 for none.
 */
export function AlertSelect({
  value,
  onChange,
  label = '提醒',
  offLabel,
  allowDefault = false,
}: {
  value: number | null | undefined;
  onChange: (minutes: number | null) => void;
  label?: string;
  offLabel?: string;
  allowDefault?: boolean;
}) {
  const choices =
    value === undefined || CHOICES.includes(value) ? CHOICES : [...CHOICES.slice(0, -1), value, null];
  return (
    <label className="task-alert fm-row">
      <span>{label}</span>
      <select
        value={value === undefined ? 'default' : value === null ? 'off' : String(value)}
        onChange={(e) => onChange(e.target.value === 'off' ? null : Number(e.target.value))}
      >
        {allowDefault && <option value="default">按默认</option>}
        {choices.map((m) => (
          <option key={m ?? 'off'} value={m === null ? 'off' : String(m)}>
            {m === null && offLabel ? offLabel : alertWord(m)}
          </option>
        ))}
      </select>
    </label>
  );
}
