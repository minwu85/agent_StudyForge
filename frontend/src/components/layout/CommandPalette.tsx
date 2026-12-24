import { Search } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { trapTab } from '../../lib/focusTrap'
import { filterCommands } from './navigation'

/**
 * A keyboard-first "go to" box (Ctrl or Cmd + K). It is only mounted while open, so its state starts fresh each
 * time, and it hands focus back to whatever had it before when it closes.
 */
export function CommandPalette({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)

  const results = useMemo(() => filterCommands(query), [query])
  const activeIndex = Math.min(active, Math.max(0, results.length - 1))

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null
    inputRef.current?.focus()
    return () => before?.focus?.()
  }, [])

  const choose = (index: number) => {
    const command = results[index]
    if (!command) return
    onClose()
    navigate(command.to)
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    trapTab(e, e.currentTarget)
    if (e.key === 'Escape') {
      e.preventDefault()
      onClose()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (results.length) setActive((activeIndex + 1) % results.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      if (results.length) setActive((activeIndex - 1 + results.length) % results.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      choose(activeIndex)
    }
  }

  return (
    <div
      className="motion-fade fixed inset-0 z-50 flex items-start justify-center bg-stone-900/40 px-4 pt-[15vh]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        tabIndex={-1}
        className="motion-pop w-full max-w-lg overflow-hidden rounded-xl border border-stone-200 bg-white shadow-xl"
        onKeyDown={onKeyDown}
      >
        <div className="flex items-center gap-2 border-b border-stone-100 px-4">
          <Search className="h-4 w-4 text-stone-500" aria-hidden="true" />
          <input
            ref={inputRef}
            role="combobox"
            aria-expanded="true"
            aria-controls="command-list"
            aria-activedescendant={results.length ? `command-${activeIndex}` : undefined}
            aria-label="Search pages and actions"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActive(0)
            }}
            placeholder="Where do you want to go?"
            className="w-full py-3 text-sm outline-none"
          />
          <kbd className="rounded border border-stone-200 px-1.5 py-0.5 text-[10px] text-stone-500">Esc</kbd>
        </div>

        <ul id="command-list" role="listbox" aria-label="Results" className="max-h-72 overflow-y-auto p-2">
          {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-stone-500">Nothing matches “{query}”.</li>}
          {results.map((command, index) => {
            const Icon = command.icon
            return (
              <li
                key={command.label}
                id={`command-${index}`}
                role="option"
                aria-selected={index === activeIndex}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(index)}
                className={`flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm ${
                  index === activeIndex ? 'bg-leaf-100 text-leaf-900' : 'text-stone-700'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0 text-leaf-600" aria-hidden="true" />
                {command.label}
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
