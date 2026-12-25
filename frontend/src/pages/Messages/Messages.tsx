import { CheckCheck, Medal, NotebookPen, Target, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHeader } from '../../components/ui/PageHeader'
import { getMessages, markAllRead, markMessageRead } from '../../services/messageApi'
import type { Message, MessageKind, MessageList } from '../../types/Message'

const KINDS: Record<MessageKind, { icon: LucideIcon; chip: string; open: string }> = {
  goal: { icon: Target, chip: 'bg-emerald-50 text-emerald-700', open: 'Go to Home' },
  mistakes: { icon: NotebookPen, chip: 'bg-rose-50 text-rose-700', open: 'Open mistakes' },
  level: { icon: Medal, chip: 'bg-amber-50 text-amber-700', open: 'See my levels' },
}

const when = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

export function Messages() {
  const [list, setList] = useState<MessageList | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [saveFailed, setSaveFailed] = useState(false)
  // Where focus goes once a button that had it has gone: a message's link, or the line that counts the unread.
  const focusOn = useRef<number | 'count' | null>(null)
  const links = useRef(new Map<number, HTMLAnchorElement>())
  const count = useRef<HTMLParagraphElement>(null)
  const saving = useRef(new Set<number | 'all'>())
  const asked = useRef(0)

  const load = useCallback(() => {
    const mine = ++asked.current
    getMessages()
      .then((loaded) => {
        if (mine !== asked.current) return
        setList(loaded)
        setLoadFailed(false)
      })
      .catch(() => {
        if (mine === asked.current) setLoadFailed(true)
      })
  }, [])

  useEffect(() => {
    load()
    // Another tab may have handed a quiz in: without this the bell would count messages the list does not show.
    window.addEventListener('focus', load)
    return () => window.removeEventListener('focus', load)
  }, [load])

  // Runs as the list is redrawn, in the same step that removes the button.
  useLayoutEffect(() => {
    const target = focusOn.current
    focusOn.current = null
    // Only if focus was left nowhere; someone who has already moved on stays where they are.
    if (target === null || document.activeElement !== document.body) return
    if (target === 'count') count.current?.focus()
    else links.current.get(target)?.focus()
  }, [list])

  function showRead(unread: number, isRead: (message: Message) => boolean) {
    asked.current++ // a list asked for before this save would show the message unread again
    setList((now) => now && { unread, items: now.items.map((m) => (isRead(m) ? { ...m, read: true } : m)) })
  }

  async function save(key: number | 'all', request: () => Promise<number>, isRead: (message: Message) => boolean) {
    if (saving.current.has(key)) return
    saving.current.add(key)
    setSaveFailed(false)
    try {
      const unread = await request()
      focusOn.current = key === 'all' ? 'count' : key
      showRead(unread, isRead)
    } catch {
      setSaveFailed(true)
    } finally {
      saving.current.delete(key)
    }
  }

  const markOne = (id: number) =>
    save(
      id,
      () => markMessageRead(id),
      (m) => m.id === id,
    )

  const markAll = (newest: number) =>
    save(
      'all',
      () => markAllRead(newest),
      (m) => m.id <= newest,
    )

  return (
    <div className="max-w-2xl">
      <PageHeader path="/messages" title="Messages" />
      <p className="mb-6 text-sm text-stone-500">
        Goals reached, mistakes waiting and levels gained.{' '}
        <Link to="/settings" className="font-medium text-leaf-700 underline">
          Choose which you get
        </Link>
      </p>

      {!list && !loadFailed && (
        <div role="status" aria-label="Loading your messages" className="h-40 rounded-2xl border border-stone-200 bg-white" />
      )}

      {loadFailed && (
        <div role="alert" className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Could not load your messages.{' '}
          <button type="button" onClick={load} className="font-medium underline">
            Try again
          </button>
        </div>
      )}

      {saveFailed && (
        <p role="alert" className="mb-4 text-sm text-red-700">
          Could not mark that as read. Try again.
        </p>
      )}

      {list && list.items.length === 0 && (
        <p className="rounded-2xl border border-stone-200 bg-white p-5 text-sm text-stone-600">
          No messages yet. Hand in a quiz and you will hear when you reach your daily goal, have mistakes waiting or move
          up a level.
        </p>
      )}

      {list && list.items.length > 0 && (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p ref={count} tabIndex={-1} role="status" className="text-sm font-medium text-stone-700">
              {list.unread === 0 ? 'All read' : `${list.unread} unread`}
            </p>
            {list.unread > 0 && (
              <button
                type="button"
                onClick={() => markAll(list.items[0].id)}
                className="inline-flex items-center gap-1.5 rounded-md border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50"
              >
                <CheckCheck className="h-4 w-4" aria-hidden="true" /> Mark all as read
              </button>
            )}
          </div>
          <ul aria-label="Your messages" className="motion-stagger space-y-3">
            {list.items.map((message) => {
              const { icon: Icon, chip, open } = KINDS[message.kind]
              return (
                <li
                  key={message.id}
                  className={`flex gap-3 rounded-2xl border p-4 ${
                    message.read ? 'border-stone-200 bg-white' : 'border-leaf-300 bg-leaf-50'
                  }`}
                >
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${chip}`}>
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <h2 className="break-words text-sm font-semibold text-stone-900">
                        {message.title}
                        {!message.read && (
                          <span className="ml-2 rounded-full bg-leaf-600 px-2 py-0.5 text-[10px] font-bold text-white">
                            New
                          </span>
                        )}
                      </h2>
                      <time dateTime={message.created_at} className="text-xs text-stone-600">
                        {when(message.created_at)}
                      </time>
                    </div>
                    <p className="mt-1 text-sm text-stone-700">{message.body}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-4 text-sm">
                      <Link
                        to={message.link}
                        ref={(node) => {
                          if (node) links.current.set(message.id, node)
                          else links.current.delete(message.id)
                        }}
                        onClick={() => !message.read && markOne(message.id)}
                        className="font-medium text-leaf-800 underline"
                      >
                        {open}
                      </Link>
                      {!message.read && (
                        <button
                          type="button"
                          onClick={() => markOne(message.id)}
                          aria-label={`Mark as read: ${message.title}`}
                          className="text-stone-600 underline hover:text-stone-900"
                        >
                          Mark as read
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </div>
  )
}
