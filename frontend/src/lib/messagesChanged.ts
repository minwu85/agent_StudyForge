/** Told whenever something may have changed the unread messages, so the bell asks the server again. */
export const MESSAGES_CHANGED = 'studyforge:messages-changed'

export function announceMessagesChanged(): void {
  window.dispatchEvent(new Event(MESSAGES_CHANGED))
}
