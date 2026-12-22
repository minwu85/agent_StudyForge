import { ACCENTS } from '../ui/accents'
import { accentForLevel, TOP_LEVEL } from './levels'

/** A level as a coloured chip: its name, and five pips of which `level` are filled. */
export function LevelBadge({ level, name }: { level: number; name: string }) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full px-2.5 py-1 text-xs font-semibold ${ACCENTS[accentForLevel(level)].chip}`}
    >
      <span aria-hidden="true" className="flex gap-0.5">
        {Array.from({ length: TOP_LEVEL }, (_, index) => (
          <span
            key={index}
            className={`h-1.5 w-1.5 rounded-full ${index < level ? 'bg-current' : 'bg-current opacity-25'}`}
          />
        ))}
      </span>
      {name}
      <span className="sr-only">
        , level {level} of {TOP_LEVEL}
      </span>
    </span>
  )
}
