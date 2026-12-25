import { ArrowDown, ArrowUp } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { NOTE_MAX, STANDARD_LAYOUT, WIDGET_TITLES } from '../../lib/widgets'
import { saveDashboardPreferences } from '../../services/preferenceApi'
import type { DashboardPreferences, WidgetId } from '../../types/Preferences'

interface Props {
  preferences: DashboardPreferences
  onSaved: (preferences: DashboardPreferences) => void
  onClose: () => void
}

const ARROW =
  'flex h-8 w-8 items-center justify-center rounded-md border border-stone-300 text-stone-700 hover:bg-stone-50 disabled:opacity-40'

/** The welcome note and which cards show in what order. Nothing changes until Save, which stores both at once. */
export function CustomisePanel({ preferences, onSaved, onClose }: Props) {
  const [note, setNote] = useState(preferences.welcome_note ?? '')
  const [widgets, setWidgets] = useState(preferences.widgets)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const [moved, setMoved] = useState<{ id: WidgetId; delta: -1 | 1; position: number } | null>(null)
  const arrows = useRef(new Map<string, HTMLButtonElement>())

  // The browser drops focus when a row moves. Put it back on the same arrow, or the other one at the end of the list.
  useEffect(() => {
    if (!moved) return
    const atEnd = moved.position === (moved.delta < 0 ? 0 : STANDARD_LAYOUT.length - 1)
    arrows.current.get(`${moved.id}:${atEnd ? -moved.delta : moved.delta}`)?.focus()
  }, [moved])

  const move = (index: number, delta: -1 | 1) => {
    const next = [...widgets]
    const [widget] = next.splice(index, 1)
    next.splice(index + delta, 0, widget)
    setWidgets(next)
    setMoved({ id: widget.id, delta, position: index + delta })
  }

  const save = async () => {
    setSaving(true)
    setFailed(false)
    try {
      onSaved(await saveDashboardPreferences({ welcome_note: note.trim() || null, widgets }))
    } catch {
      setFailed(true)
      setSaving(false)
    }
  }

  const arrow = (index: number, delta: -1 | 1) => {
    const { id } = widgets[index]
    const Icon = delta < 0 ? ArrowUp : ArrowDown
    return (
      <button
        type="button"
        ref={(element) => {
          if (element) arrows.current.set(`${id}:${delta}`, element)
        }}
        aria-label={`Move ${WIDGET_TITLES[id]} ${delta < 0 ? 'up' : 'down'}`}
        disabled={index + delta < 0 || index + delta >= widgets.length}
        onClick={() => move(index, delta)}
        className={ARROW}
      >
        <Icon className="h-4 w-4" aria-hidden="true" />
      </button>
    )
  }

  return (
    <section aria-labelledby="customise-title" className="animate-rise rounded-2xl border border-stone-200 bg-white p-5">
      <h2 id="customise-title" className="text-sm font-semibold text-stone-700">
        Customise your dashboard
      </h2>

      <label htmlFor="welcome-note" className="mt-4 block text-sm font-medium text-stone-700">
        Welcome note
      </label>
      <textarea
        id="welcome-note"
        autoFocus
        rows={2}
        maxLength={NOTE_MAX}
        value={note}
        onChange={(event) => setNote(event.target.value)}
        placeholder="A goal, a date, a reminder to yourself"
        className="mt-1 w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-800"
      />
      <p className="text-right text-xs text-stone-500">
        {note.length}/{NOTE_MAX}
      </p>

      <p className="mt-2 text-sm font-medium text-stone-700">Cards, from the top</p>
      <ul className="mt-1 divide-y divide-stone-100">
        {widgets.map((widget, index) => (
          <li key={widget.id} className="flex items-center justify-between gap-3 py-2">
            <label className="flex min-w-0 items-center gap-2 text-sm text-stone-800">
              <input
                type="checkbox"
                aria-label={`Show ${WIDGET_TITLES[widget.id]}`}
                checked={widget.visible}
                onChange={() =>
                  setWidgets(widgets.map((w) => (w.id === widget.id ? { ...w, visible: !w.visible } : w)))
                }
                className="h-4 w-4 accent-leaf-700"
              />
              {WIDGET_TITLES[widget.id]}
            </label>
            <span className="flex shrink-0 gap-2">
              {arrow(index, -1)}
              {arrow(index, 1)}
            </span>
          </li>
        ))}
      </ul>
      <p role="status" className="sr-only">
        {moved ? `${WIDGET_TITLES[moved.id]} is now ${moved.position + 1} of ${widgets.length}` : ''}
      </p>

      {failed && (
        <p role="alert" className="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          Could not save your dashboard. Try again.
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            setWidgets(STANDARD_LAYOUT)
            setMoved(null)
          }}
          className="text-sm font-medium text-leaf-700 hover:underline"
        >
          Standard layout
        </button>
        <span className="flex gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-md border border-stone-300 px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => void save()}
            disabled={saving}
            className="rounded-md bg-emerald-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </span>
      </div>
    </section>
  )
}
