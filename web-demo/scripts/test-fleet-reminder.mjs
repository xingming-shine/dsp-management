import assert from "node:assert/strict"
import { test } from "node:test"

import {
  countExposure, getDeadline, isReminder, reconcileExposure, wasAlreadyShown,
} from "../src/features/fleet-withdrawal-reminder/assessment.ts"
import { scenarios } from "../src/features/fleet-withdrawal-reminder/demo-data.ts"

const { one, two, three, newRelease } = scenarios
const today = one.date
const tomorrow = scenarios.oneEnded.date

test("only eight metrics contribute to the returned reminder", () => {
  assert.equal(scenarios.long.result.metrics.length, 8)
  assert.equal(new Set(scenarios.long.result.metrics.map(item => item.metricCode)).size, 8)
  assert.deepEqual(scenarios.pickupOnly.result, { overallCycle: 0, metrics: [] })
  assert.deepEqual(scenarios.mixed.result.metrics.map(item => item.metricName), ["断更率"])
  assert.equal(scenarios.mixed.result.overallCycle, 1)
  for (const { result } of Object.values(scenarios)) {
    if (!result?.metrics.length) continue
    assert.ok(result.metrics.every(item => item.metricName !== "领件率"))
    assert.equal(result.overallCycle, Math.max(...result.metrics.map(item => item.consecutiveWeeks)))
  }
})

test("weeks are required even with no details, but only cycles 1 and 2 require a valid end date", () => {
  for (const overallCycle of [1, 2, 3]) {
    for (const assessmentWeek of [undefined, "", "1", "W1", "W00", "W54", "2026-W01"]) {
      assert.equal(isReminder({ ...one.result, overallCycle, assessmentWeek, metrics: [] }), false)
    }
    for (const assessmentWeek of ["W01", "W09", "W10", "W50", "W53"]) {
      assert.ok(isReminder({ ...one.result, overallCycle, assessmentWeek, metrics: [] }))
    }
    assert.equal(isReminder({ ...one.result, overallCycle, periodEnd: undefined }), overallCycle === 3)
  }
  assert.ok(!isReminder(scenarios.invalid.result))
  assert.ok(isReminder(scenarios.partial.result))
  assert.equal(getDeadline(one.result.periodEnd), today)
})

test("same period, revision, next period, stale and inconsistent results", () => {
  const saved = countExposure({}, one.result, today)
  const revised = { ...one.result, metrics: [] }
  assert.ok(wasAlreadyShown(reconcileExposure(saved, revised, tomorrow), revised))
  const next = reconcileExposure(saved, newRelease.result, newRelease.date)
  assert.ok(!wasAlreadyShown(next, newRelease.result))
  assert.equal(reconcileExposure(next, one.result, today), "stale")
  assert.equal(reconcileExposure(next, { ...newRelease.result, assessmentWeek: "W48" }, today), "conflict")
  const withoutDate = reconcileExposure(saved, scenarios.riskWithoutDate.result, today)
  assert.deepEqual(withoutDate.latestPeriod, saved.latestPeriod)
  assert.equal(withoutDate.daily, undefined)
})

test("both a repeated week number in a later year and W53 to W01 allow a new exposure", () => {
  for (const [last, current] of [
    [scenarios.sameWeekNextYear.previouslyShown, one.result],
    [{ assessmentWeek: "W53", periodEnd: "2027-01-03" }, { ...one.result, assessmentWeek: "W01", periodEnd: "2027-01-10" }],
  ]) {
    const previous = { latestPeriod: { ...last, oneWeekShown: true } }
    const next = reconcileExposure(previous, current, today)
    assert.ok(!wasAlreadyShown(next, current))
    assert.ok(wasAlreadyShown(countExposure(next, current, today), current))
  }
})

test("daily limit survives a new release and allows only the 2 to 3 escalation", () => {
  const saved = countExposure({}, two.result, today)
  const newTwo = { ...newRelease.result, overallCycle: 2 }
  const next = reconcileExposure(saved, newTwo, today)
  assert.ok(wasAlreadyShown(next, newTwo))
  const risk = { ...newTwo, overallCycle: 3 }
  assert.ok(!wasAlreadyShown(next, risk))
  const shown = countExposure(next, risk, today)
  for (const sample of [one, two, three]) {
    assert.ok(wasAlreadyShown(shown, { ...newTwo, overallCycle: sample.result.overallCycle }))
  }
  assert.ok(!wasAlreadyShown(reconcileExposure(shown, newTwo, tomorrow), newTwo))
})
