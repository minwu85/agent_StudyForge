import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { askStudy } from '../../services/studyApi'
import type { StudyChatResponse } from '../../types/Study'
import { Study } from './Study'

vi.mock('../../services/courseApi', () => ({
  getCourses: vi.fn(async () => [{ id: 7, name: 'Intro to CS', description: null }]),
}))
vi.mock('../../services/studyApi', () => ({ askStudy: vi.fn() }))
const ask = vi.mocked(askStudy)

const reply = (changes: Partial<StudyChatResponse> = {}): StudyChatResponse => ({
  question: 'What is a heap?',
  answer: 'A heap keeps the smallest element at the root.',
  model: 'claude-opus-5-6',
  used_llm: true,
  notice: null,
  level_name: null,
  sources: [{ document_id: 1, document_filename: 'notes.pdf', page_number: 2, similarity: 0.83, excerpt: 'A heap' }],
  prompt: 'THE WHOLE PROMPT',
  ...changes,
})

async function asked(response: StudyChatResponse) {
  const user = userEvent.setup()
  ask.mockResolvedValue(response)
  render(
    <MemoryRouter>
      <Study />
    </MemoryRouter>,
  )
  await screen.findByText('Intro to CS')
  await user.type(screen.getByRole('textbox', { name: 'Your question' }), 'What is a heap?')
  await user.click(screen.getByRole('button', { name: 'Ask' }))
  await screen.findByText(response.answer)
  return user
}

beforeEach(() => ask.mockReset())

describe('Study: how the answer was made', () => {
  it('names the model that wrote it and asks the reader to check the sources', async () => {
    await asked(reply())

    expect(ask).toHaveBeenCalledWith('What is a heap?', 7)
    expect(screen.getByText(/Written by claude-opus-5-6 from your material/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'AI answer settings' })).not.toBeInTheDocument()
  })

  it('names the level it was written for', async () => {
    await asked(reply({ level_name: 'Advanced' }))

    expect(screen.getByText(/from your material, for your level \(Advanced\)\. Check it/)).toBeInTheDocument()
  })

  it('claims no level when there is none', async () => {
    await asked(reply())

    expect(screen.getByText(/from your material\. Check it/)).toBeInTheDocument()
    expect(screen.queryByText(/for your level/)).not.toBeInTheDocument()
  })

  it('says why no model wrote it, with a way to the setting', async () => {
    await asked(reply({ used_llm: false, model: 'none (closest passage)', notice: 'AI answers are off.' }))

    expect(screen.getByText('AI answers are off.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'AI answer settings' })).toHaveAttribute('href', '/settings')
    expect(screen.queryByText(/Written by/)).not.toBeInTheDocument()
  })

  it('shows what was left out of a model answer, without the settings link', async () => {
    await asked(reply({ notice: 'The answer was cut off at the length limit.' }))

    expect(screen.getByText('The answer was cut off at the length limit.')).toBeInTheDocument()
    expect(screen.getByText(/Written by claude-opus-5-6/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'AI answer settings' })).not.toBeInTheDocument()
  })

  it('shows neither a notice nor a model when there was nothing to answer from', async () => {
    await asked(reply({ used_llm: false, notice: null, sources: [], answer: 'I could not find anything.' }))

    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(screen.queryByText(/Written by/)).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Sources' })).not.toBeInTheDocument()
  })

  it('shows the prompt only when asked for', async () => {
    const user = await asked(reply())
    expect(screen.queryByText('THE WHOLE PROMPT')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'View the prompt built from your passages' }))
    expect(screen.getByText('THE WHOLE PROMPT')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Hide the prompt built from your passages' }))
    expect(screen.queryByText('THE WHOLE PROMPT')).not.toBeInTheDocument()
  })

  it('does not let a question grow past what the server takes', async () => {
    await asked(reply())
    expect(screen.getByRole('textbox', { name: 'Your question' })).toHaveAttribute('maxlength', '2000')
  })
})
