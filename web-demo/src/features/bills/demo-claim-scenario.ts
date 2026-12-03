const businessTimeZone = "America/New_York"
const snapshot = new Date(Math.floor(Date.now() / 60_000) * 60_000)
const formatter = new Intl.DateTimeFormat("en-US", {
  timeZone: businessTimeZone, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
})
const parts = Object.fromEntries(formatter.formatToParts(snapshot).map((part) => [part.type, part.value]))
export const scenarioBusinessDay = `${parts.year}-${parts.month}-${parts.day}`
export const scenarioBillId = `AP${scenarioBusinessDay.replaceAll("-", "").slice(2)}9001`
export const scenarioWaybillNo = (index: number) => `GFUS${scenarioBusinessDay.replaceAll("-", "").slice(2)}${String(index).padStart(7, "0")}`

// Keep the demo bill within today's New York business day and its seven-day appeal window.
const midnightAsUtc = Date.parse(`${scenarioBusinessDay}T00:00:00Z`)
let businessMidnight = midnightAsUtc
for (let attempt = 0; attempt < 3; attempt += 1) {
  const shown = Object.fromEntries(formatter.formatToParts(new Date(businessMidnight)).map((part) => [part.type, part.value]))
  const shownAsUtc = Date.UTC(Number(shown.year), Number(shown.month) - 1, Number(shown.day), Number(shown.hour), Number(shown.minute), Number(shown.second))
  businessMidnight += midnightAsUtc - shownAsUtc
}
const generated = Math.max(businessMidnight, snapshot.getTime() - 4 * 60 * 60_000)
const confirmed = generated + Math.min(10 * 60_000, Math.max(0, snapshot.getTime() - generated) / 10)
const eventEnd = Math.max(confirmed, snapshot.getTime() - 60_000)

export const scenarioGeneratedAt = new Date(generated).toISOString()
export const scenarioConfirmedAt = new Date(confirmed).toISOString()
export const scenarioSnapshotAt = snapshot.toISOString()
export const scenarioEventAt = (fraction: number) => new Date(confirmed + (eventEnd - confirmed) * fraction).toISOString()
