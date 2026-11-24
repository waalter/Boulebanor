import initSqlJs, { type Database } from 'sql.js'
import type { Conversation, Inbox, Message } from './types'

/** Apple Cocoa epoch: 2001-01-01 UTC, stored as nanoseconds. */
const COCOA_EPOCH_MS = Date.UTC(2001, 0, 1)

function appleDateToJs(raw: number | null | undefined): Date | undefined {
  if (raw == null || Number.isNaN(raw) || raw === 0) return undefined
  // chat.db uses nanoseconds; some exports use seconds
  const ms =
    Math.abs(raw) > 1e14
      ? COCOA_EPOCH_MS + raw / 1_000_000
      : Math.abs(raw) > 1e11
        ? COCOA_EPOCH_MS + raw / 1_000
        : COCOA_EPOCH_MS + raw * 1000
  const d = new Date(ms)
  return Number.isNaN(d.getTime()) ? undefined : d
}

function extractTextFromAttributedBody(blob: Uint8Array | null): string {
  if (!blob || blob.length === 0) return ''
  // attributedBody is an NSAttributedString archive; plain UTF-8/UTF-16 strings often appear inside.
  const asLatin = Array.from(blob, (b) => String.fromCharCode(b)).join('')
  // Prefer NSString payloads after the classic marker
  const marker = 'NSString'
  const idx = asLatin.indexOf(marker)
  if (idx !== -1) {
    const slice = asLatin.slice(idx + marker.length)
    // Strip control chars and keep printable runs
    const cleaned = slice.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, ' ')
    const match = cleaned.match(/[\p{L}\p{N}\p{P}\p{Zs}\p{Emoji}].{0,4000}/u)
    if (match) {
      return match[0].replace(/\s+/g, ' ').trim()
    }
  }

  try {
    const decoded = new TextDecoder('utf-8', { fatal: false }).decode(blob)
    const printable = decoded.replace(/[^\P{C}\n\t]/gu, '').trim()
    if (printable.length > 1) return printable.slice(0, 4000)
  } catch {
    // ignore
  }
  return ''
}

function queryAll(db: Database, sql: string): Record<string, unknown>[] {
  const result = db.exec(sql)
  if (!result.length) return []
  const { columns, values } = result[0]
  return values.map((row) => {
    const obj: Record<string, unknown> = {}
    columns.forEach((col, i) => {
      obj[col] = row[i]
    })
    return obj
  })
}

function tableExists(db: Database, name: string): boolean {
  const rows = queryAll(
    db,
    `SELECT name FROM sqlite_master WHERE type='table' AND name='${name.replace(/'/g, "''")}'`,
  )
  return rows.length > 0
}

function toUint8(value: unknown): Uint8Array | null {
  if (value instanceof Uint8Array) return value
  if (value instanceof ArrayBuffer) return new Uint8Array(value)
  if (Array.isArray(value)) return Uint8Array.from(value as number[])
  return null
}

export async function parseChatDb(file: ArrayBuffer): Promise<Inbox> {
  const SQL = await initSqlJs({
    locateFile: (f) => `/${f}`,
  })
  const db = new SQL.Database(new Uint8Array(file))

  try {
    if (!tableExists(db, 'message') || !tableExists(db, 'chat')) {
      throw new Error(
        'Filen ser inte ut som en iPhone sms.db / Messages-databas (saknar tabeller).',
      )
    }

    const chats = queryAll(
      db,
      `
      SELECT
        c.ROWID as id,
        COALESCE(NULLIF(c.display_name, ''), c.chat_identifier) as title,
        c.chat_identifier as identifier
      FROM chat c
      ORDER BY c.ROWID DESC
      `,
    )

    const hasAttributed = (() => {
      try {
        queryAll(db, 'SELECT attributedBody FROM message LIMIT 1')
        return true
      } catch {
        return false
      }
    })()

    const conversations: Conversation[] = []

    for (const chat of chats) {
      const chatId = Number(chat.id)
      const title = String(chat.title || chat.identifier || `Chatt ${chatId}`)
      const identifier = String(chat.identifier || '')

      const messageSql = hasAttributed
        ? `
        SELECT
          m.ROWID as id,
          m.text as text,
          m.attributedBody as attributedBody,
          m.is_from_me as isFromMe,
          m.date as date,
          COALESCE(m.service, '') as service
        FROM message m
        INNER JOIN chat_message_join cmj ON cmj.message_id = m.ROWID
        WHERE cmj.chat_id = ?
        ORDER BY m.date ASC
        LIMIT 2000
        `
        : `
        SELECT
          m.ROWID as id,
          m.text as text,
          m.is_from_me as isFromMe,
          m.date as date,
          COALESCE(m.service, '') as service
        FROM message m
        INNER JOIN chat_message_join cmj ON cmj.message_id = m.ROWID
        WHERE cmj.chat_id = ?
        ORDER BY m.date ASC
        LIMIT 2000
        `

      const messages: Message[] = []
      try {
        const stmt = db.prepare(messageSql)
        stmt.bind([chatId])
        while (stmt.step()) {
          const row = stmt.getAsObject() as Record<string, unknown>
          let text = typeof row.text === 'string' ? row.text : ''
          if (!text) {
            const blob = toUint8(row.attributedBody)
            if (blob) text = extractTextFromAttributedBody(blob)
          }
          text = (text || '').trim()
          if (!text) continue

          const date = appleDateToJs(Number(row.date))
          messages.push({
            id: Number(row.id),
            text,
            isFromMe: Number(row.isFromMe) === 1,
            date: date ?? new Date(0),
            service: String(row.service || 'iMessage'),
          })
        }
        stmt.free()
      } catch {
        continue
      }

      if (messages.length === 0) continue

      const last = messages[messages.length - 1]
      conversations.push({
        id: chatId,
        title,
        identifier,
        lastMessage: last.text,
        lastDate: last.date,
        messages,
      })
    }

    conversations.sort((a, b) => {
      const ta = a.lastDate?.getTime() ?? 0
      const tb = b.lastDate?.getTime() ?? 0
      return tb - ta
    })

    if (conversations.length === 0) {
      throw new Error(
        'Inga läsbara meddelanden hittades. Använd en okrypterad iPhone-backup och filen 3d0d7e5fb2ce288813306e4d4636395e047a3d28.',
      )
    }

    return { source: 'backup', conversations }
  } finally {
    db.close()
  }
}
