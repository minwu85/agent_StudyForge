import { NAV_ITEMS } from '../layout/navigation'
import { ACCENTS } from './accents'

/**
 * The opening of a page: the section's icon in its colour (looked up from the same table as the sidebar, so a section
 * is one colour everywhere) beside the page's one level-1 heading. A path with no navigation entry gets the title alone.
 */
export function PageHeader({ path, title, className = 'mb-2' }: { path: string; title: string; className?: string }) {
  const item = NAV_ITEMS.find((nav) => nav.to === path)
  const Icon = item?.icon
  return (
    <div className={`animate-rise flex items-center gap-3 ${className}`}>
      {item && Icon && (
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${ACCENTS[item.accent].chip}`}>
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
      )}
      <h1 className="text-2xl font-bold tracking-tight text-stone-900">{title}</h1>
    </div>
  )
}
