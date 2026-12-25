import { Bell } from 'lucide-react'
import { NavLink } from 'react-router-dom'

/** The bell in the header: a link to the messages, with the unread count in its name and, for the eye, on a badge. */
export function MessageBell({ unread }: { unread: number }) {
  return (
    <NavLink
      to="/messages"
      aria-label={unread > 0 ? `Messages, ${unread} unread` : 'Messages'}
      className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-500 hover:border-leaf-300 hover:text-stone-800 aria-[current=page]:border-leaf-400 aria-[current=page]:text-leaf-800"
    >
      <Bell className="h-4 w-4" aria-hidden="true" />
      {unread > 0 && (
        // Keyed by the number, so it pops again when the number changes.
        <span
          key={unread}
          aria-hidden="true"
          className="motion-pop absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-leaf-600 px-1 text-[10px] font-bold text-white"
        >
          {unread > 9 ? '9+' : unread}
        </span>
      )}
    </NavLink>
  )
}
