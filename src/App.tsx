import { useEffect, useMemo, useRef, useState } from 'react'
import { demoInbox } from './demoData'
import { formatListTime, formatMessageTime, initials, shouldShowTimestamp } from './format'
import { parseChatDb } from './parseChatDb'
import type { Conversation, Inbox } from './types'

function Avatar({ name }: { name: string }) {
  return <div className="avatar" aria-hidden>{initials(name)}</div>
}

function Welcome({
  onDemo,
  onPickFile,
  busy,
  error,
}: {
  onDemo: () => void
  onPickFile: () => void
  busy: boolean
  error: string | null
}) {
  return (
    <div className="welcome">
      <div className="welcome-card">
        <div className="logo-lg" aria-hidden />
        <div className="badge">Windows · lokal</div>
        <h1>Bubbla</h1>
        <p className="lead">
          Läs dina iMessage/SMS från en iPhone-backup på Windows. Allt stannar
          i webbläsaren — inget skickas till någon server.
        </p>
        <div className="actions">
          <button className="primary-btn" type="button" onClick={onPickFile} disabled={busy}>
            {busy ? 'Läser databas…' : 'Öppna backup-fil'}
          </button>
          <button className="ghost-btn" type="button" onClick={onDemo} disabled={busy}>
            Visa exempel
          </button>
        </div>
        {error ? <p className="error">{error}</p> : null}
        <div className="howto">
          <strong>Så gör du på Windows (utan Mac)</strong>
          <ol>
            <li>
              Installera <strong>Apple Devices</strong> (eller iTunes) och ta en
              lokal backup av iPhone. Välj <em>inte</em> “Kryptera lokal
              backup” om du kan undvika det.
            </li>
            <li>
              Gå till{' '}
              <code>
                %USERPROFILE%\Apple\MobileSync\Backup\&lt;enhets-id&gt;\
              </code>{' '}
              (äldre iTunes:{' '}
              <code>
                %APPDATA%\Apple Computer\MobileSync\Backup\&lt;enhets-id&gt;\
              </code>
              ).
            </li>
            <li>
              Hitta filen{' '}
              <code>3d0d7e5fb2ce288813306e4d4636395e047a3d28</code> (ingen
              filändelse — det är <code>sms.db</code>) och öppna den här.
            </li>
          </ol>
          <p className="note">
            Apple erbjuder ingen officiell iMessage-app för Windows. Live-chatt
            kräver en Mac-brygga eller en tjänst som Beeper. Bubbla är till för
            att <em>läsa</em> meddelanden du redan har i en backup.
          </p>
        </div>
      </div>
    </div>
  )
}

function ThreadView({
  conversation,
  onBack,
}: {
  conversation: Conversation | null
  onBack: () => void
}) {
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [conversation?.id, conversation?.messages.length])

  if (!conversation) {
    return (
      <div className="empty-thread">
        <div>
          <div className="logo" style={{ margin: '0 auto 14px' }} aria-hidden />
          <h2 style={{ margin: 0, fontFamily: 'var(--display)' }}>Välj en konversation</h2>
          <p style={{ color: 'var(--ink-soft)' }}>Dina trådar syns i listan till vänster.</p>
        </div>
      </div>
    )
  }

  return (
    <>
      <header className="thread-header">
        <button className="mobile-back" type="button" onClick={onBack}>
          ←
        </button>
        <Avatar name={conversation.title} />
        <div>
          <h2>{conversation.title}</h2>
          <p>{conversation.identifier}</p>
        </div>
      </header>
      <div className="messages">
        {conversation.messages.map((msg, i) => {
          const prev = conversation.messages[i - 1]
          const showTime = shouldShowTimestamp(msg.date, prev?.date)
          return (
            <div key={msg.id}>
              {showTime ? (
                <div className="day-chip">{formatMessageTime(msg.date)}</div>
              ) : null}
              <div
                className={`bubble-row ${msg.isFromMe ? 'me' : 'them'}`}
                style={{ animationDelay: `${Math.min(i, 12) * 18}ms` }}
              >
                <div>
                  <div className={`bubble ${msg.isFromMe ? 'me' : 'them'}`}>{msg.text}</div>
                  {msg.service && msg.service !== 'iMessage' ? (
                    <div className="service-tag">{msg.service}</div>
                  ) : null}
                </div>
              </div>
            </div>
          )
        })}
        <div ref={endRef} />
      </div>
    </>
  )
}

export default function App() {
  const [inbox, setInbox] = useState<Inbox | null>(null)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [mobileThread, setMobileThread] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const filtered = useMemo(() => {
    if (!inbox) return []
    const q = query.trim().toLowerCase()
    if (!q) return inbox.conversations
    return inbox.conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.identifier.toLowerCase().includes(q) ||
        (c.lastMessage || '').toLowerCase().includes(q),
    )
  }, [inbox, query])

  const selected =
    inbox?.conversations.find((c) => c.id === selectedId) ?? filtered[0] ?? null

  useEffect(() => {
    if (selected && selectedId !== selected.id) {
      setSelectedId(selected.id)
    }
  }, [selected, selectedId])

  async function handleFile(file: File) {
    setBusy(true)
    setError(null)
    try {
      const buf = await file.arrayBuffer()
      const parsed = await parseChatDb(buf)
      setInbox(parsed)
      setSelectedId(parsed.conversations[0]?.id ?? null)
      setMobileThread(false)
      setQuery('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Kunde inte läsa filen.')
    } finally {
      setBusy(false)
    }
  }

  function loadDemo() {
    setError(null)
    setInbox(demoInbox)
    setSelectedId(demoInbox.conversations[0].id)
    setMobileThread(false)
  }

  function reset() {
    setInbox(null)
    setSelectedId(null)
    setQuery('')
    setError(null)
    setMobileThread(false)
  }

  if (!inbox) {
    return (
      <div className="app-shell">
        <div className="frame" style={{ gridTemplateColumns: '1fr' }}>
          <Welcome
            onDemo={loadDemo}
            onPickFile={() => fileRef.current?.click()}
            busy={busy}
            error={error}
          />
          <input
            ref={fileRef}
            type="file"
            accept="*/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void handleFile(f)
              e.target.value = ''
            }}
          />
        </div>
      </div>
    )
  }

  return (
    <div className="app-shell">
      <div className={`frame ${mobileThread ? 'show-thread' : ''}`}>
        <aside className="sidebar">
          <div className="brand">
            <div className="brand-mark">
              <div className="logo" aria-hidden />
              <h1>Bubbla</h1>
            </div>
            <p>
              {inbox.source === 'demo' ? 'Exempeldata' : 'iPhone-backup'} ·{' '}
              {inbox.conversations.length} konversationer
            </p>
          </div>
          <div className="search">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Sök konversationer"
              aria-label="Sök konversationer"
            />
          </div>
          <div className="conv-list">
            {filtered.map((c) => (
              <button
                key={c.id}
                type="button"
                className={`conv-item ${selected?.id === c.id ? 'active' : ''}`}
                onClick={() => {
                  setSelectedId(c.id)
                  setMobileThread(true)
                }}
              >
                <Avatar name={c.title} />
                <div className="conv-meta">
                  <strong>{c.title}</strong>
                  <span>{c.lastMessage}</span>
                </div>
                <div className="conv-time">{formatListTime(c.lastDate)}</div>
              </button>
            ))}
          </div>
          <div className="sidebar-footer">
            <button type="button" onClick={() => fileRef.current?.click()} disabled={busy}>
              Ny backup
            </button>
            <button type="button" onClick={reset}>
              Starta om
            </button>
          </div>
        </aside>
        <section className="thread">
          <ThreadView conversation={selected} onBack={() => setMobileThread(false)} />
        </section>
        <input
          ref={fileRef}
          type="file"
          accept="*/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void handleFile(f)
            e.target.value = ''
          }}
        />
      </div>
    </div>
  )
}
