export type Cycle = 0 | 1 | 2 | 3
export type AlertCycle = Exclude<Cycle, 0>

export type AssessmentMetric = {
  metricCode: string
  metricName: string
  currentValue: number | null
  targetValue: string | null
  consecutiveWeeks: AlertCycle
}

export type FleetAssessment = {
  overallCycle: Cycle
  assessmentWeek?: string
  periodEnd?: string
  metrics: AssessmentMetric[]
}

export type ReminderAssessment = FleetAssessment & (
  | { overallCycle: 1 | 2; assessmentWeek: string; periodEnd: string }
  | { overallCycle: 3; assessmentWeek: string }
)

export function getDeadline(periodEnd?: string) {
  if (!periodEnd || !/^\d{4}-\d{2}-\d{2}$/.test(periodEnd)) return null
  const date = new Date(`${periodEnd}T00:00:00Z`)
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== periodEnd) {
    return null
  }
  date.setUTCDate(date.getUTCDate() + 7)
  return date.toISOString().slice(0, 10)
}

export function isReminder(assessment: FleetAssessment): assessment is ReminderAssessment {
  const { overallCycle, assessmentWeek, periodEnd } = assessment
  if (typeof assessmentWeek !== "string" || !/^W(0[1-9]|[1-4]\d|5[0-3])$/.test(assessmentWeek)) return false
  return overallCycle === 3 ||
    ((overallCycle === 1 || overallCycle === 2) && getDeadline(periodEnd) !== null)
}

export type AssessmentPeriod = {
  assessmentWeek: string
  periodEnd: string
}

export type ExposureRecord = {
  latestPeriod?: AssessmentPeriod & { oneWeekShown: boolean }
  daily?: { businessDate: string; highestCycle: 2 | 3 }
}

// Keep the latest confirmed period even when the new assessment is not a one-week
// reminder. A late response must not restore an earlier period's display state.
export function reconcileExposure(
  record: ExposureRecord,
  assessment: ReminderAssessment,
  businessDate: string,
): ExposureRecord | "stale" | "conflict" {
  const { assessmentWeek, periodEnd } = assessment
  let latestPeriod = record.latestPeriod
  if (periodEnd && getDeadline(periodEnd)) {
    if (!latestPeriod || periodEnd > latestPeriod.periodEnd) {
      latestPeriod = { assessmentWeek, periodEnd, oneWeekShown: false }
    } else if (periodEnd < latestPeriod.periodEnd) {
      return "stale"
    } else if (assessmentWeek !== latestPeriod.assessmentWeek) {
      return "conflict"
    }
  }
  return {
    latestPeriod,
    daily: record.daily?.businessDate === businessDate ? record.daily : undefined,
  }
}

export function wasAlreadyShown(record: ExposureRecord, assessment: ReminderAssessment) {
  if (assessment.overallCycle === 1 && record.latestPeriod?.oneWeekShown) return true
  return (record.daily?.highestCycle ?? 0) >= assessment.overallCycle
}

export function countExposure(
  record: ExposureRecord,
  assessment: ReminderAssessment,
  businessDate: string,
): ExposureRecord {
  if (assessment.overallCycle === 1) {
    const { assessmentWeek, periodEnd } = assessment
    return { ...record, latestPeriod: { assessmentWeek, periodEnd, oneWeekShown: true } }
  }
  return { ...record, daily: { businessDate, highestCycle: assessment.overallCycle } }
}
