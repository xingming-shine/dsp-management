import type { FeedbackEntry } from "./demo-types"
import { formatDate } from "../../lib/date-time.ts"

export interface FeedbackQuery {
  user: string
  fleets: string[]
  keyword: string
  range?: { start: string; end: string }
}

// Clamp to the last day of the target month, including leap years.
export function feedbackCutoff(now: Date) {
  const cutoff = new Date(now)
  cutoff.setUTCMonth(now.getUTCMonth() - 6, 1)
  const lastDay = new Date(Date.UTC(cutoff.getUTCFullYear(), cutoff.getUTCMonth() + 1, 0))
  cutoff.setUTCDate(Math.min(now.getUTCDate(), lastDay.getUTCDate()))
  return cutoff
}

export function feedbackDay(value: Date | string, timeZone: string) {
  return formatDate(value, { timeZone, dateFormat: "yyyy/MM/dd HH:mm:ss" }).replaceAll("/", "-")
}

// Exports and list counts use the same authorized turns, before grouping by user.
export function filterFeedback(entries: FeedbackEntry[], query: FeedbackQuery, timeZone: string) {
  const user = query.user.toLowerCase()
  const term = query.keyword.toLowerCase()
  return entries.filter(entry => {
    if (user && !entry.userName.toLowerCase().includes(user) && !entry.userId.toLowerCase().includes(user)) return false
    if (query.fleets.length && !query.fleets.includes(entry.organizationId)) return false
    if (term && !entry.question.toLowerCase().includes(term)) return false
    if (query.range) {
      const day = feedbackDay(entry.createdAt, timeZone)
      return day >= query.range.start && day <= query.range.end
    }
    return true
  })
}

export function feedbackUsers(entries: FeedbackEntry[]) {
  const users = new Map<string, FeedbackEntry>()
  for (const entry of entries) {
    if (!users.has(entry.userId)) users.set(entry.userId, entry)
  }
  return [...users.values()]
}
