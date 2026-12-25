/**
 * Every page, drawn through the real route table with data in it, checked for the things a screen reader or a
 * keyboard needs: one level-1 heading, a name on every control, button and link, no id used twice and no reference to
 * an id that is not there, one main area, and a tab title of its own. Only the server is replaced.
 */
import { configure, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '../App'
import { loadAllPages } from '../pages/lazyPages'
import { server } from './fakeServer'

vi.mock('../services/api', async () => (await import('./fakeServer')).apiModule)

/** Address, its tab title, and words that are only there once its data has arrived. */
const PAGES: [string, string, string | RegExp][] = [
  ['/', 'Home', 'Recent quizzes'],
  ['/assistant', 'Assistant', 'Intro to CS'],
  ['/documents', 'Documents', 'notes.pdf'],
  ['/study', 'Study', 'Intro to CS'],
  ['/tutor', 'Tutor', /Week 1: Fundamentals/],
  ['/topics', 'Topics', 'Practice Databases'],
  ['/quiz/setup', 'Quiz', /Week 1: Fundamentals/],
  ['/mistakes', 'Mistakes', 'Correct answer:'],
  ['/coding', 'Coding', 'Write sum_even.'],
  ['/plan', 'Study plan', 'Review Databases'],
  ['/history', 'History', 'Showing 1 of 1'],
  ['/progress', 'Progress', 'Practise Databases next.'],
  ['/skills', 'My levels', 'By topic'],
  ['/messages', 'Messages', 'Goal reached'],
  ['/skills/placement', 'Placement quiz', 'Start the placement quiz'],
  ['/settings', 'Settings', 'When I reach my daily goal'],
  ['/profile', 'Profile', 'Your details'],
  ['/admin/users', 'Accounts', 'Showing 1 of 1'],
  ['/quiz/7', 'Exam', 'Question 1'],
  ['/results/7', 'Results', 'By topic'],
  ['/nothing-here', 'Page not found', 'Go to Home'],
]

// Each check draws the whole app; with every file running at once that can take over the usual second.
configure({ asyncUtilTimeout: 5000 })

beforeAll(async () => {
  await loadAllPages()
}, 60_000)

beforeEach(() => {
  server.reset()
  localStorage.clear()
  sessionStorage.clear()
})

async function open(path: string, ready: string | RegExp) {
  const view = render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  )
  const main = await screen.findByRole('main')
  await waitFor(() => expect(within(main).queryAllByText(ready, { exact: typeof ready !== 'string' }).length).toBeGreaterThan(0))
  return view
}

describe('every page, with its data', () => {
  it.each(PAGES)('%s ("%s") has what a screen reader needs', async (path, name, ready) => {
    const { container } = await open(path, ready)

    expect(document.title).toBe(`${name} · StudyForge`)
    expect(screen.getAllByRole('heading', { level: 1 }), 'level-1 headings').toHaveLength(1)
    expect(screen.getAllByRole('main')).toHaveLength(1)

    for (const role of ['button', 'link', 'checkbox', 'radio', 'combobox', 'textbox', 'spinbutton', 'progressbar', 'img']) {
      for (const element of screen.queryAllByRole(role)) {
        expect(element, `a ${role} with no name: ${element.outerHTML.slice(0, 160)}`).toHaveAccessibleName()
      }
    }
    for (const control of container.querySelectorAll('input:not([type=hidden]), select, textarea')) {
      expect(control, `a field with no name: ${control.outerHTML.slice(0, 160)}`).toHaveAccessibleName()
    }

    const ids = [...document.querySelectorAll('[id]')].map((element) => element.id)
    expect(ids.filter((id, i) => ids.indexOf(id) !== i), 'ids used twice').toEqual([])
    for (const attribute of ['aria-labelledby', 'aria-describedby', 'aria-controls', 'for']) {
      for (const element of document.querySelectorAll(`[${attribute}]`)) {
        for (const id of element.getAttribute(attribute)!.split(/\s+/)) {
          expect(document.getElementById(id), `${attribute}="${id}" points at nothing`).not.toBeNull()
        }
      }
    }
    // A label with no control names nothing.
    for (const label of document.querySelectorAll('label')) {
      expect(label.control, `a label tied to nothing: "${label.textContent}"`).not.toBeNull()
    }

    expect(server.unknown, 'asked the server for something this check does not have').toEqual([])
  })
})
