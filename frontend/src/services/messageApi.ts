import { announceMessagesChanged } from '../lib/messagesChanged'
import type { MessageKind, MessageList, MessageSettings } from '../types/Message'
import { api } from './api'

export async function getMessages(): Promise<MessageList> {
  const { data } = await api.get<MessageList>('/messages')
  return data
}

export async function getUnreadCount(): Promise<number> {
  const { data } = await api.get<{ unread: number }>('/messages/unread')
  return data.unread
}

export async function markMessageRead(id: number): Promise<number> {
  const { data } = await api.post<{ unread: number }>(`/messages/${id}/read`)
  announceMessagesChanged()
  return data.unread
}

/** `upTo` is the newest message shown: one that arrived since stays unread. */
export async function markAllRead(upTo: number): Promise<number> {
  const { data } = await api.post<{ unread: number }>('/messages/read-all', { up_to: upTo })
  announceMessagesChanged()
  return data.unread
}

export async function getMessageSettings(): Promise<MessageSettings> {
  const { data } = await api.get<MessageSettings>('/messages/settings')
  return data
}

export async function setMessageWanted(kind: MessageKind, wanted: boolean): Promise<MessageSettings> {
  const { data } = await api.patch<MessageSettings>('/messages/settings', { [kind]: wanted })
  return data
}
