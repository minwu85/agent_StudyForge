import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AxiosError, type AxiosResponse } from 'axios'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as courseApi from '../../services/courseApi'
import * as documentApi from '../../services/documentApi'
import { deferred } from '../../test/deferred'
import type { DocumentPublic } from '../../types/Document'
import { Documents } from './Documents'

vi.mock('../../services/courseApi', () => ({ getCourses: vi.fn(), getWeeks: vi.fn() }))
vi.mock('../../services/documentApi', () => ({
  getDocuments: vi.fn(),
  uploadDocument: vi.fn(),
  deleteDocument: vi.fn(),
  searchDocuments: vi.fn(),
}))
const getDocuments = vi.mocked(documentApi.getDocuments)
const deleteDocument = vi.mocked(documentApi.deleteDocument)

const NOTES = { id: 3, filename: 'notes.pdf', status: 'ready', page_count: 2, chunk_count: 4, pages_needing_ocr: 0 } as DocumentPublic

beforeEach(() => {
  vi.mocked(courseApi.getCourses).mockReset().mockResolvedValue([{ id: 1, name: 'Intro to CS', description: null }])
  vi.mocked(courseApi.getWeeks).mockReset().mockResolvedValue([])
  getDocuments.mockReset().mockResolvedValue([NOTES])
  deleteDocument.mockReset().mockResolvedValue(undefined as never)
})

const open = async () => {
  const user = userEvent.setup({ delay: null })
  render(<Documents />)
  await user.click(await screen.findByRole('button', { name: 'Delete notes.pdf' }))
  return user
}

describe('Documents page: deleting', () => {
  it('asks first, with the safe button focused, and keeping it gives focus back', async () => {
    const user = await open()

    expect(deleteDocument).not.toHaveBeenCalled()
    expect(screen.getByRole('alertdialog', { name: 'Delete notes.pdf?' })).toHaveTextContent('cannot be undone')
    expect(screen.getByRole('button', { name: 'Keep it' })).toHaveFocus()

    await user.click(screen.getByRole('button', { name: 'Keep it' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Delete notes.pdf' })).toHaveFocus()
    expect(deleteDocument).not.toHaveBeenCalled()
  })

  it('ignores the second click of a double click', async () => {
    await open()

    fireEvent.click(screen.getByRole('button', { name: 'Yes, delete' }), { detail: 2 })
    fireEvent.click(screen.getByRole('button', { name: 'Keep it' }), { detail: 2 })

    expect(deleteDocument).not.toHaveBeenCalled()
    expect(screen.getByRole('alertdialog')).toBeInTheDocument()
  })

  it('sends one request however often it is pressed, then reloads the list', async () => {
    const slow = deferred<never>()
    deleteDocument.mockReturnValue(slow.promise)
    const user = await open()
    getDocuments.mockResolvedValue([])

    await user.click(screen.getByRole('button', { name: 'Yes, delete' }))
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }))
    expect(deleteDocument).toHaveBeenCalledExactlyOnceWith(3)

    await act(async () => slow.resolve(undefined as never))
    expect(screen.getByText('No documents uploaded yet.')).toBeInTheDocument()
  })

  it('says so when it fails, and lets you try again', async () => {
    deleteDocument.mockRejectedValue(new Error('offline'))
    const user = await open()

    await user.click(screen.getByRole('button', { name: 'Yes, delete' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not delete notes.pdf. Try again.')
    expect(screen.getByRole('button', { name: 'Yes, delete' })).toBeEnabled()
  })
})

describe('Documents page: asking about another document', () => {
  it('focuses that question\'s safe button, not a "Delete" that was kept earlier', async () => {
    getDocuments.mockResolvedValue([NOTES, { ...NOTES, id: 4, filename: 'slides.pdf' }])
    const user = userEvent.setup({ delay: null })
    render(<Documents />)
    await user.click(await screen.findByRole('button', { name: 'Delete slides.pdf' }))
    await user.click(screen.getByRole('button', { name: 'Keep it' }))
    await user.click(screen.getByRole('button', { name: 'Delete slides.pdf' }))

    await user.click(screen.getByRole('button', { name: 'Delete notes.pdf' }))

    expect(screen.getByRole('button', { name: 'Keep it' })).toHaveFocus()
    expect(screen.getByRole('alertdialog', { name: 'Delete notes.pdf?' })).toBeInTheDocument()
  })
})

describe('Documents page: a refused upload', () => {
  const choose = async (user: ReturnType<typeof userEvent.setup>, size = 1) => {
    render(<Documents />)
    await screen.findByText('notes.pdf')
    const file = new File(['x'], 'slides.pdf', { type: 'application/pdf' })
    Object.defineProperty(file, 'size', { value: size })
    await user.upload(screen.getByLabelText('PDF file'), file)
    await user.click(screen.getByRole('button', { name: 'Upload' }))
  }

  it("shows the server's reason, not a guess", async () => {
    vi.mocked(documentApi.uploadDocument).mockReset().mockRejectedValue(
      new AxiosError('no', undefined, undefined, undefined, { data: { detail: 'The file is larger than 20 MB.' } } as AxiosResponse),
    )
    await choose(userEvent.setup({ delay: null }))

    expect(await screen.findByRole('alert')).toHaveTextContent('The file is larger than 20 MB.')
  })

  it('asks about the server when there was no answer', async () => {
    vi.mocked(documentApi.uploadDocument).mockReset().mockRejectedValue(new Error('offline'))
    await choose(userEvent.setup({ delay: null }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Upload failed. Is the backend running?')
  })

  it('names the size when a very large file is cut off before any answer', async () => {
    vi.mocked(documentApi.uploadDocument).mockReset().mockRejectedValue(new Error('connection reset'))
    await choose(userEvent.setup({ delay: null }), 40 * 1024 * 1024)

    expect(await screen.findByRole('alert')).toHaveTextContent('The file is larger than 20 MB.')
  })
})
