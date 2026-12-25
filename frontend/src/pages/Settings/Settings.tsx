import { Minus, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTheme } from '../../hooks/useTheme'
import { isRepeatClick } from '../../lib/clicks'
import { DEFAULT_GOAL, MAX_GOAL, MIN_GOAL } from '../../lib/dailyGoal'
import { useDailyGoal } from '../../lib/useDailyGoal'
import type { ThemeChoice } from '../../lib/theme'
import { LoadError } from '../../components/ui/LoadError'
import { PageHeader } from '../../components/ui/PageHeader'
import { AiAnswers } from '../../components/settings/AiAnswers'
import { MessageChoices } from '../../components/settings/MessageChoices'

const THEME_OPTIONS: { value: ThemeChoice; label: string; hint: string }[] = [
  { value: 'light', label: 'Light', hint: 'Always light' },
  { value: 'dark', label: 'Dark', hint: 'Always dark' },
  { value: 'system', label: 'Match my system', hint: 'Follows your operating system, even while the page is open' },
]

const SHORTCUTS: { keys: string; does: string }[] = [
  { keys: 'Ctrl or Cmd + K', does: 'Open the command palette from any page' },
  { keys: 'A, B, C, D', does: 'Answer the current exam question' },
  { keys: 'Left and Right arrows', does: 'Previous and next exam question' },
  { keys: 'F', does: 'Flag or unflag the current exam question' },
  { keys: 'Esc', does: 'Close the palette or the review dialog' },
]

export function Settings() {
  const { choice, setChoice } = useTheme()
  const { goal, unavailable, saveFailed, change, retry } = useDailyGoal()
  const locked = goal === null || unavailable
  const [confirmingReset, setConfirmingReset] = useState(false)
  const [kept, setKept] = useState(false) // cancelled: focus goes back to the button that asked

  const changeGoal = (delta: number) => {
    if (goal !== null) change(goal + delta)
  }

  const reset = () => {
    setChoice('system')
    if (!locked) change(DEFAULT_GOAL)
    setConfirmingReset(false)
    setKept(false)
  }

  return (
    <div className="max-w-2xl">
      <PageHeader path="/settings" title="Settings" />
      <p className="mb-6 text-sm text-stone-500">The theme and the answers of an unfinished exam are kept in this browser. Your daily goal, messages and the AI answers switch belong to your account.</p>

      <div className="space-y-6">
        <fieldset className="rounded-xl border border-stone-200 bg-white p-5">
          <legend className="px-1 text-sm font-semibold text-stone-700">Appearance</legend>
          <div className="mt-1 space-y-2">
            {THEME_OPTIONS.map((option) => (
              <label key={option.value} className="flex cursor-pointer items-start gap-3 rounded-lg p-2 hover:bg-stone-50">
                <input
                  type="radio"
                  name="theme"
                  value={option.value}
                  checked={choice === option.value}
                  onChange={() => setChoice(option.value)}
                  className="mt-1 accent-leaf-600"
                />
                <span>
                  <span className="block text-sm font-medium text-stone-900">{option.label}</span>
                  <span className="block text-xs text-stone-500">{option.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <section aria-label="Daily goal" className="rounded-xl border border-stone-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-stone-700">Daily goal</h2>
          <p className="mt-1 text-xs text-stone-500">How many quizzes you want to finish each day. It drives the ring on Home.</p>
          <div className="mt-3 flex items-center gap-3">
            <button
              onClick={() => changeGoal(-1)}
              disabled={locked || goal <= MIN_GOAL}
              aria-label="Lower daily goal"
              className="flex h-8 w-8 items-center justify-center rounded border border-stone-300 text-stone-600 hover:bg-stone-50 disabled:opacity-40"
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="min-w-28 text-center text-sm font-medium text-stone-900" aria-live="polite">
              {goal === null ? 'Loading…' : `${goal} ${goal === 1 ? 'quiz' : 'quizzes'} a day`}
            </span>
            <button
              onClick={() => changeGoal(1)}
              disabled={locked || goal >= MAX_GOAL}
              aria-label="Raise daily goal"
              className="flex h-8 w-8 items-center justify-center rounded border border-stone-300 text-stone-600 hover:bg-stone-50 disabled:opacity-40"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          {unavailable && (
            <LoadError onRetry={retry} className="mt-2">
              Your goal could not be loaded, so it cannot be changed now.
            </LoadError>
          )}
          {saveFailed && (
            <p role="alert" className="mt-2 text-xs text-red-700">
              Could not save your goal. It is unchanged.
            </p>
          )}
        </section>

        <MessageChoices />

        <AiAnswers />

        <section aria-label="Keyboard shortcuts" className="rounded-xl border border-stone-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-stone-700">Keyboard shortcuts</h2>
          <dl className="mt-3 space-y-2 text-sm">
            {SHORTCUTS.map((shortcut) => (
              <div key={shortcut.keys} className="flex flex-wrap items-baseline justify-between gap-x-4">
                <dt>
                  <kbd className="rounded border border-stone-300 bg-stone-50 px-1.5 py-0.5 text-xs text-stone-700">{shortcut.keys}</kbd>
                </dt>
                <dd className="text-stone-600">{shortcut.does}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-label="Reset" className="rounded-xl border border-stone-200 bg-white p-5">
          <h2 className="text-sm font-semibold text-stone-700">Reset</h2>
          <p className="mt-1 text-xs text-stone-500">
            Puts the theme back to following your system and the daily goal back to {DEFAULT_GOAL}. Your quizzes,
            mistakes, messages, dashboard layout and the AI answers switch are not touched.
          </p>
          {confirmingReset ? (
            <div role="alertdialog" aria-label="Reset your preferences?" className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              <span>Reset your preferences?</span>
              <button onClick={(e) => !isRepeatClick(e) && reset()} className="rounded-md bg-stone-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-stone-900">
                Yes, reset
              </button>
              <button
                autoFocus
                onClick={(e) => {
                  if (isRepeatClick(e)) return
                  setConfirmingReset(false)
                  setKept(true)
                }}
                className="rounded-md border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50">
                Cancel
              </button>
            </div>
          ) : (
            <button
              autoFocus={kept}
              onClick={() => setConfirmingReset(true)}
              className="mt-3 rounded-md border border-stone-300 px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50"
            >
              Reset my preferences
            </button>
          )}
        </section>
      </div>
    </div>
  )
}
