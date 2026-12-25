import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { getUnreadCount } from '../services/messageApi'
import { MESSAGES_CHANGED } from './messagesChanged'

/**
 * How many messages are unread. Asked again on every new page, when the window gets focus (another tab may have handed a
 * quiz in) and when something announces a change. Nothing polls: messages only come from the person's own actions.
 */
export function useUnreadCount(): number {
  const { pathname } = useLocation()
  const [unread, setUnread] = useState(0)
  const asked = useRef(0)

  const refresh = useCallback(() => {
    const mine = ++asked.current
    getUnreadCount()
      .then((count) => {
        if (mine === asked.current) setUnread(count) // an older answer arriving late is out of date
      })
      .catch(() => undefined) // the bell is a bonus: a failed count keeps the last one
  }, [])

  useEffect(() => {
    refresh()
  }, [pathname, refresh])

  useEffect(() => {
    window.addEventListener(MESSAGES_CHANGED, refresh)
    window.addEventListener('focus', refresh)
    return () => {
      window.removeEventListener(MESSAGES_CHANGED, refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [refresh])

  return unread
}
