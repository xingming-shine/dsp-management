import { DEFAULT_TIME_ZONE } from "../../lib/date-time.ts"

const calendar = new Intl.DateTimeFormat("en-US", {
  timeZone: DEFAULT_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
  hourCycle: "h23", hour: "2-digit", minute: "2-digit", second: "2-digit",
})

// Use a UTC calendar for arithmetic on business-local wall clock fields.
function wallTime(instant: number) {
  const parts = Object.fromEntries(calendar.formatToParts(instant).map(part => [part.type, Number(part.value)]))
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second, instant % 1000)
}

export function messageCutoff(now: number) {
  const local = new Date(wallTime(now))
  const day = local.getUTCDate()
  local.setUTCMonth(local.getUTCMonth() - 6, 1)
  const lastDay = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + 1, 0)).getUTCDate()
  local.setUTCDate(Math.min(day, lastDay))
  const target = local.getTime()
  // Apply the offset on the target date, which may be in a different DST period.
  const estimate = target + (target - wallTime(target))
  const adjusted = estimate + (target - wallTime(estimate))
  // At the spring transition, move a nonexistent time forward by the DST gap.
  return wallTime(adjusted) < target ? estimate : adjusted
}

export function messageWindow(now = Date.now()) {
  const cutoff = messageCutoff(now)
  return (timestamp: string) => {
    const sent = Date.parse(timestamp)
    return sent >= cutoff && sent <= now
  }
}
