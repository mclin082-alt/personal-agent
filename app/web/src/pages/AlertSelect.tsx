import { alertWord } from '@pa/domain';

/** When to notify (ADR 0035 round 2): an ordinary field, like Apple's "Alert" row. null = off. */
const CHOICES: readonly (number | null)[] = [0, 5, 10, 15, 30, 60, 120, 1440, 2880, null];

export function AlertSelect({
  value,
  onChange,
  label = '提醒',
}: {
  value: number | null;
  onChange: (minutes: number | null) => void;
  label?: string;
}) {
  const choices = CHOICES.includes(value) ? CHOICES : [...CHOICES.slice(0, -1), value, null];
  return (
    <label className="task-alert small">
      {label}
      <select
        value={value === null ? 'off' : String(value)}
        onChange={(e) => onChange(e.target.value === 'off' ? null : Number(e.target.value))}
      >
        {choices.map((m) => (
          <option key={m ?? 'off'} value={m === null ? 'off' : String(m)}>
            {alertWord(m)}
          </option>
        ))}
      </select>
    </label>
  );
}
