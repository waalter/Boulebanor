export type Message = {
  id: number
  text: string
  isFromMe: boolean
  date: Date
  service: string
}

export type Conversation = {
  id: number
  title: string
  identifier: string
  lastMessage?: string
  lastDate?: Date
  messages: Message[]
}

export type Inbox = {
  source: 'demo' | 'backup'
  conversations: Conversation[]
}
