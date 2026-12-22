import assert from "node:assert/strict"
import { test } from "node:test"
import { feedbackCutoff, feedbackDay, feedbackUsers, filterFeedback } from "../src/features/message-center/feedback.ts"
import { feedbackSamples } from "../src/features/message-center/feedback-samples.ts"

const now = new Date("2026-12-22T07:00:00Z")
const entries = feedbackSamples(now)
  .filter(entry => entry.createdAt >= feedbackCutoff(now).toISOString())
  .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
const query = options => feedbackUsers(filterFeedback(entries, { user: "", keyword: "", fleets: [], ...options }, "America/New_York"))

test("one row per user, even across fleets and sources, with independent namesakes", () => {
  assert.equal(query().length, 13)
  assert.deepEqual(query({ user: "aLeX" }).map(row => row.userId), ["21672", "100103"])
  assert.equal(query({ user: "1672" })[0].organizationId, "org-1")
  assert.equal(entries.filter(entry => entry.userId === "21672").length, 22)
  assert.equal(query({ user: "21704" })[0].answer, null)
})

test("select the newest matching user question across history, never an AI answer", () => {
  const [hit] = query({ user: "21672", keyword: "理赔申诉", fleets: ["org-2", "org-4"] })
  assert.equal(hit.question, "理赔申诉提交以后在哪里看进度？")
  assert.equal(hit.source, "Web")
  assert.equal(query({ keyword: "按申诉工单号查看进度" }).length, 0)
  assert.equal(query({ keyword: "gofo12345678" }).length, 1)
  assert.equal(query({ keyword: "incidencias" }).length, 1)
})

test("filter by the user's local day, including both endpoints", () => {
  const range = { start: "2026-12-21", end: "2026-12-21" }
  assert.equal(query({ user: "21672", range })[0].organizationId, "org-2")
  assert.equal(feedbackDay("2026-12-22T01:00:00Z", "America/New_York"), range.start)
  assert.equal(feedbackDay("2026-12-22T01:00:00Z", "Asia/Shanghai"), "2026-12-22")
})

test("six calendar months, including short months and leap days", () => {
  assert.equal(query({ user: "100109" }).length, 1)
  assert.equal(query({ user: "100110" }).length, 0)
  assert.equal(feedbackCutoff(new Date("2024-08-31T21:10:00Z")).toISOString(), "2024-02-29T21:10:00.000Z")
})
