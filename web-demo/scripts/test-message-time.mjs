import assert from "node:assert/strict"
import test from "node:test"
import { formatMessageTime } from "../src/lib/date-time.ts"
import { messageCutoff, messageWindow } from "../src/features/message-center/message-window.ts"

const now = new Date("2026-12-23T01:30:00Z") // 12/22 20:30 New York
const iso = ms => new Date(ms).toISOString()

test("compact inbox and full detail use the publication date in the display zone", () => {
  const sent = "2026-12-22T14:05:07Z"
  assert.equal(formatMessageTime(sent, "zh", { now }), "09:05")
  assert.equal(formatMessageTime(sent, "zh", { now, full: true }), "12/22/2026 09:05:07")
  assert.equal(formatMessageTime("2026-11-07T13:15:00Z", "es", { now }), "11/07 08:15")
  assert.equal(formatMessageTime("2026-12-22T05:00:00Z", "en", { now }), "00:00")
  assert.equal(formatMessageTime(sent, "zh", { now, timeZone: "Asia/Shanghai" }), "昨天 22:05")
  for (const [language, word] of Object.entries({ zh: "昨天", en: "Yesterday", es: "Ayer" })) {
    assert.equal(formatMessageTime("2026-12-22T04:30:05Z", language, { now }), word + " 23:30")
  }
})

test("year boundary is tested in January without adding prior-year data in December", () => {
  const january = new Date("2027-01-01T05:00:00Z")
  const previous = "2026-12-18T21:09:07Z"
  assert.ok(messageWindow(+january)(previous))
  assert.equal(formatMessageTime(previous, "zh", { now: january }), "12/18/2026 16:09:07")
  assert.equal(formatMessageTime("2027-01-01T04:59:59Z", "zh", { now: january }), "昨天 23:59")
  assert.equal(messageWindow(+now)("2026-01-01T04:59:59Z"), false)
})

test("six calendar months include both boundaries, with month-end clamping", () => {
  const cutoff = messageCutoff(+now)
  const visible = messageWindow(+now)
  assert.equal(iso(cutoff), "2026-06-23T00:30:00.000Z")
  assert.equal(visible(iso(cutoff - 1)), false)
  assert.equal(visible(iso(cutoff)), true)
  assert.equal(visible(iso(+now)), true)
  assert.equal(visible(iso(+now + 1)), false)
  assert.equal(visible("invalid"), false)
  assert.equal(iso(messageCutoff(Date.parse("2024-08-31T16:00:00Z"))), "2024-02-29T17:00:00.000Z")
  assert.equal(iso(messageCutoff(Date.parse("2026-08-31T16:00:00Z"))), "2026-02-28T17:00:00.000Z")
})

test("calendar days follow local midnight across both daylight saving transitions", () => {
  const short = new Date("2026-03-09T04:01:00Z")
  const long = new Date("2026-11-02T04:59:00Z")
  assert.equal(formatMessageTime("2026-03-08T05:10:00Z", "en", { now: short }), "Yesterday 00:10")
  assert.equal(formatMessageTime("2026-11-01T04:10:00Z", "en", { now: long }), "00:10")
  assert.equal(iso(messageCutoff(Date.parse("2026-09-08T06:30:00Z"))), "2026-03-08T07:30:00.000Z")
})
