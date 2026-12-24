import { X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { NavLink } from 'react-router-dom'
import { trapTab } from '../../lib/focusTrap'
import { ACCENTS } from '../ui/accents'
import { NAV_GROUPS } from './navigation'

/**
 * Every page, in groups, for the phone's "More" button. It is only mounted while open and hands focus back to the
 * button that opened it. Choosing a page closes it; so do Escape and a tap outside.
 */
export function MobileMenu({ onClose }: { onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    return () => before?.focus?.()
  }, [])

  const onKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    trapTab(e, e.currentTarget)
    if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
    }
  }

  return (
    <div
      className="motion-fade fixed inset-0 z-50 flex items-end bg-stone-900/40 md:hidden"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className="motion-sheet max-h-[85vh] w-full overflow-y-auto rounded-t-2xl border-t border-stone-200 bg-white p-4 pb-8"
      >
        <div className="mb-3 flex items-center justify-between">
          <p className="text-sm font-semibold text-stone-900">All pages</p>
          <button
            ref={closeRef}
            onClick={onClose}
            aria-label="Close menu"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-200 text-stone-500 hover:text-stone-800"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        {NAV_GROUPS.map((group) => (
          <section key={group.title ?? 'home'} className="mb-4">
            {group.title && (
              <h2 className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-stone-500">{group.title}</h2>
            )}
            <ul className="grid grid-cols-2 gap-2">
              {group.items.map(({ to, label, icon: Icon, accent, end }) => (
                <li key={to}>
                  <NavLink
                    to={to}
                    end={end}
                    onClick={onClose}
                    className="flex items-center gap-3 rounded-xl border border-stone-200 px-3 py-2.5 text-sm font-medium text-stone-800 aria-[current=page]:border-stone-300 aria-[current=page]:bg-stone-100"
                  >
                    <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${ACCENTS[accent].chip}`}>
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    {label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
