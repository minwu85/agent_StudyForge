import type { LucideIcon } from 'lucide-react'
import { ACCENTS, type Accent } from '../ui/accents'

export function StatTile({
  icon: Icon,
  label,
  value,
  hint,
  accent = 'leaf',
}: {
  icon: LucideIcon
  label: string
  value: string
  hint?: string
  accent?: Accent
}) {
  return (
    <div role="group" aria-label={label} className="lift rounded-2xl border border-stone-200 bg-white p-4">
      <div className="flex items-center gap-2.5">
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${ACCENTS[accent].chip}`}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
        <span className="text-xs font-medium text-stone-600">{label}</span>
      </div>
      <p className="mt-3 text-3xl font-bold tracking-tight text-stone-900">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-stone-500">{hint}</p>}
    </div>
  )
}
