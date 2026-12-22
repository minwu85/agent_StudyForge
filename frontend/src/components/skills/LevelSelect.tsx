import type { LevelInfo } from '../../types/Skill'

interface LevelSelectProps {
  label: string
  /** The level now, or null when none has been chosen. */
  value: number | null
  levels: LevelInfo[]
  disabled?: boolean
  onChange: (level: number) => void
  /** Shown as the first, unselectable option while `value` is null. */
  placeholder?: string
}

/** Choosing a level by hand: a native select, so the keyboard, screen readers and the phone's own picker all work. */
export function LevelSelect({
  label,
  value,
  levels,
  disabled,
  onChange,
  placeholder = 'Choose a level',
}: LevelSelectProps) {
  return (
    <label className="inline-flex max-w-full flex-col gap-1 text-xs font-medium text-stone-600">
      {label}
      <select
        value={value ?? ''}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        className="max-w-full rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm font-normal text-stone-800 disabled:opacity-60"
      >
        {value === null && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {levels.map((info) => (
          <option key={info.level} value={info.level}>
            {info.name}
          </option>
        ))}
      </select>
    </label>
  )
}
