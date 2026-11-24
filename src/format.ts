export function formatListTime(date?: Date): string {
  if (!date || date.getTime() === 0) return ''
  const now = new Date()
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()

  if (sameDay) {
    return date.toLocaleTimeString('sv-SE', {
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate()
  ) {
    return 'Igår'
  }

  const weekAgo = new Date(now.getTime() - 6 * 86_400_000)
  if (date >= weekAgo) {
    return date.toLocaleDateString('sv-SE', { weekday: 'short' })
  }

  return date.toLocaleDateString('sv-SE', {
    year: date.getFullYear() === now.getFullYear() ? undefined : 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

export function formatMessageTime(date: Date): string {
  if (!date || date.getTime() === 0) return ''
  return date.toLocaleString('sv-SE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function shouldShowTimestamp(
  current: Date,
  previous?: Date,
): boolean {
  if (!previous) return true
  return current.getTime() - previous.getTime() > 15 * 60_000
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}
