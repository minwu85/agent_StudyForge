import { useCallback, useEffect, useRef, useState } from 'react'
import { messageFrom } from '../../lib/apiError'
import { isRepeatClick } from '../../lib/clicks'
import { useCourse } from '../../lib/useCourse'
import { getWeeks } from '../../services/courseApi'
import { deleteDocument, getDocuments, searchDocuments, uploadDocument } from '../../services/documentApi'
import type { WeekSummary } from '../../types/Course'
import type { ChunkSearchResult, DocumentPublic } from '../../types/Document'
import { CourseProblem } from '../../components/ui/CourseProblem'
import { LoadError } from '../../components/ui/LoadError'
import { PageHeader } from '../../components/ui/PageHeader'

// The server's default limit (MAX_UPLOAD_BYTES). The server decides; this only words a failure that got no answer.
const MAX_UPLOAD_BYTES = 20 * 1024 * 1024

const STATUS_STYLES: Record<DocumentPublic['status'], string> = {
  pending: 'bg-stone-100 text-stone-600',
  processing: 'bg-amber-100 text-amber-700',
  ready: 'bg-emerald-100 text-emerald-700',
  failed: 'bg-red-100 text-red-700',
}

export function Documents() {
  const courseState = useCourse()
  const { course } = courseState
  const [weeks, setWeeks] = useState<WeekSummary[]>([])
  // null until the list has arrived: before that, nothing may claim there are no documents.
  const [documents, setDocuments] = useState<DocumentPublic[] | null>(null)
  const [listFailed, setListFailed] = useState(false)
  const [selectedWeekId, setSelectedWeekId] = useState<string>('')
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [asking, setAsking] = useState<number | null>(null) // the document being asked about
  const [kept, setKept] = useState<number | null>(null) // kept after being asked: focus goes back
  const [deleting, setDeleting] = useState(false)

  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [results, setResults] = useState<ChunkSearchResult[] | null>(null)

  const loadDocuments = useCallback((courseId: number) => {
    setListFailed(false)
    getDocuments(courseId)
      .then(setDocuments)
      .catch(() => setListFailed(true))
  }, [])

  useEffect(() => {
    if (!course) return
    getWeeks(course.id)
      .then(setWeeks)
      .catch(() => undefined) // a week is optional when uploading
    getDocuments(course.id)
      .then(setDocuments)
      .catch(() => setListFailed(true))
  }, [course])

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault()
    const file = fileInputRef.current?.files?.[0]
    if (!course || !file) return

    setUploading(true)
    setError(null)
    try {
      await uploadDocument(course.id, selectedWeekId ? Number(selectedWeekId) : null, file)
      loadDocuments(course.id)
      if (fileInputRef.current) fileInputRef.current.value = ''
    } catch (problem) {
      // The server says which rule the file broke: not a PDF, too large, too many documents. A file far over the limit
      // is cut off while still being sent, so the browser gets no answer to show.
      const unanswered = file.size > MAX_UPLOAD_BYTES ? 'The file is larger than 20 MB.' : 'Upload failed. Is the backend running?'
      setError(messageFrom(problem, unanswered))
    } finally {
      setUploading(false)
    }
  }

  async function handleDelete(doc: DocumentPublic) {
    if (!course) return
    setDeleting(true)
    setError(null)
    try {
      await deleteDocument(doc.id)
      setAsking(null)
      loadDocuments(course.id)
      setResults(null)
    } catch {
      setError(`Could not delete ${doc.filename}. Try again.`)
    } finally {
      setDeleting(false)
    }
  }

  async function handleSearch(e: React.FormEvent) {
    e.preventDefault()
    if (!query.trim()) return
    setSearching(true)
    setError(null)
    try {
      const found = await searchDocuments(query, course?.id)
      setResults(found)
    } catch {
      setError('Search failed.')
    } finally {
      setSearching(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto space-y-10">
      <div>
        <PageHeader path="/documents" title="Documents" />
        {course && <p className="text-sm text-stone-500 mb-6">{course.name}</p>}

        <CourseProblem {...courseState} />
        {error && (
          <p role="alert" className="mb-4 text-red-600 text-sm">
            {error}
          </p>
        )}

        <form onSubmit={handleUpload} className="rounded-lg border border-stone-200 bg-white p-5 space-y-4">
          <div>
            <label htmlFor="doc-week" className="block text-sm font-medium text-stone-700 mb-1">Week (optional)</label>
            <select
              id="doc-week"
              value={selectedWeekId}
              onChange={(e) => setSelectedWeekId(e.target.value)}
              className="w-full rounded-md border border-stone-300 px-3 py-2"
            >
              <option value="">No specific week</option>
              {weeks.map((w) => (
                <option key={w.id} value={w.id}>
                  Week {w.week_number}: {w.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="doc-file" className="block text-sm font-medium text-stone-700 mb-1">PDF file</label>
            <input
              id="doc-file"
              ref={fileInputRef}
              type="file"
              accept="application/pdf"
              aria-describedby="doc-file-rules"
              className="w-full rounded-md border border-stone-300 px-3 py-2 text-sm"
            />
            <p id="doc-file-rules" className="mt-1 text-xs text-stone-500">
              Up to 20 MB and 500 pages.
            </p>
          </div>
          <button
            type="submit"
            disabled={uploading || !course}
            className="w-full rounded-lg bg-leaf-600 px-6 py-2.5 text-white font-medium hover:bg-leaf-700 disabled:opacity-50 transition-colors"
          >
            {uploading ? 'Uploading & processing…' : 'Upload'}
          </button>
        </form>

        {listFailed && course && (
          <LoadError onRetry={() => loadDocuments(course.id)} className="mt-6">
            Could not load documents.
          </LoadError>
        )}
        {documents === null && course && !listFailed && (
          <p className="mt-6 text-sm text-stone-500">Loading your documents…</p>
        )}
        <div className="motion-stagger mt-6 space-y-3">
          {documents?.length === 0 && <p className="text-sm text-stone-500">No documents uploaded yet.</p>}
          {documents?.map((doc) => (
            <div
              key={doc.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-stone-200 bg-white px-4 py-3"
            >
              <div>
                <p className="font-medium text-stone-900 text-sm">{doc.filename}</p>
                <p className="text-xs text-stone-500 mt-0.5">
                  {doc.page_count ?? '?'} page{doc.page_count === 1 ? '' : 's'} · {doc.chunk_count} chunk
                  {doc.chunk_count === 1 ? '' : 's'}
                  {doc.pages_needing_ocr > 0 && (
                    <span className="text-amber-700"> · {doc.pages_needing_ocr} scanned page(s) skipped (OCR not implemented yet)</span>
                  )}
                  {doc.status === 'failed' && doc.error_message && (
                    <span className="text-red-600"> · {doc.error_message}</span>
                  )}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <span className={`rounded px-2 py-1 text-xs font-medium ${STATUS_STYLES[doc.status]}`}>{doc.status}</span>
                {asking !== doc.id && (
                  <button
                    autoFocus={kept === doc.id}
                    onClick={() => {
                      setKept(null)
                      setAsking(doc.id)
                    }}
                    aria-label={`Delete ${doc.filename}`}
                    className="text-xs text-stone-500 hover:text-red-600"
                  >
                    Delete
                  </button>
                )}
              </div>
              {asking === doc.id && (
                <div
                  role="alertdialog"
                  aria-label={`Delete ${doc.filename}?`}
                  className="motion-pop flex w-full flex-wrap items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2"
                >
                  <p className="text-sm text-red-700">Delete this document? This cannot be undone.</p>
                  <button
                    onClick={(e) => !isRepeatClick(e) && void handleDelete(doc)}
                    disabled={deleting}
                    className="rounded-md bg-red-800 px-3 py-1 text-xs font-semibold text-white hover:bg-red-900 disabled:opacity-50"
                  >
                    Yes, delete
                  </button>
                  <button
                    autoFocus
                    onClick={(e) => {
                      if (isRepeatClick(e)) return
                      setAsking(null)
                      setKept(doc.id)
                    }}
                    className="rounded-md border border-stone-300 bg-white px-3 py-1 text-xs font-medium hover:bg-stone-50"
                  >
                    Keep it
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <div>
        <h2 className="text-lg font-semibold text-stone-900 mb-3">Search your material</h2>
        <form onSubmit={handleSearch} className="flex gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search your material"
            placeholder="e.g. What ordering does a stack use?"
            className="flex-1 rounded-md border border-stone-300 px-3 py-2"
          />
          <button
            type="submit"
            disabled={searching}
            className="rounded-md bg-stone-800 px-4 py-2 text-sm font-medium text-white hover:bg-stone-900 disabled:opacity-50"
          >
            {searching ? 'Searching…' : 'Search'}
          </button>
        </form>

        {results && (
          <div className="mt-4 space-y-3">
            {results.length === 0 && <p className="text-sm text-stone-500">No matches found.</p>}
            {results.map((r, i) => (
              <div key={i} className="rounded-lg border border-stone-200 bg-white p-4">
                <div className="flex items-center justify-between text-xs text-stone-500 mb-2">
                  <span>
                    {r.document_filename}
                    {r.page_number !== null && ` · page ${r.page_number}`}
                  </span>
                  <span>{Math.round(r.similarity * 100)}% match</span>
                </div>
                <p className="text-sm text-stone-700">{r.content}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
