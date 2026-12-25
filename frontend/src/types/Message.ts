export type MessageKind = 'goal' | 'mistakes' | 'level'

export interface Message {
  id: number
  kind: MessageKind
  title: string
  body: string
  link: string
  created_at: string
  read: boolean
}

export interface MessageList {
  unread: number
  items: Message[]
}

/** Which kinds of message the person wants. */
export type MessageSettings = Record<MessageKind, boolean>
