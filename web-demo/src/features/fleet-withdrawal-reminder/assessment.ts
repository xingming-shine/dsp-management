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
  assessmentId?: string
  assessmentWeek?: string
  periodEnd?: string
  metrics: AssessmentMetric[]
}

export type ReminderAssessment = FleetAssessment & {
  overallCycle: AlertCycle
  assessmentId: string
}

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
  const { overallCycle, assessmentId, periodEnd } = assessment
  return Boolean(
    assessmentId && (overallCycle === 3 ||
      ((overallCycle === 1 || overallCycle === 2) && getDeadline(periodEnd)))
  )
}

export type ExposureRecord = {
  oneWeekAssessment?: string
  daily?: { businessDate: string; highestCycle: AlertCycle }
}

export function reconcileExposure(
  record: ExposureRecord,
  assessment: FleetAssessment,
  businessDate: string,
): ExposureRecord {
  return {
    oneWeekAssessment: assessment.assessmentId && assessment.assessmentId !== record.oneWeekAssessment
      ? undefined
      : record.oneWeekAssessment,
    daily: record.daily?.businessDate === businessDate ? record.daily : undefined,
  }
}

export function wasAlreadyShown(
  record: ExposureRecord,
  assessment: ReminderAssessment,
) {
  if (assessment.overallCycle === 1 && record.oneWeekAssessment === assessment.assessmentId) {
    return true
  }
  return (record.daily?.highestCycle ?? 0) >= assessment.overallCycle
}

export function countExposure(
  record: ExposureRecord,
  assessment: ReminderAssessment,
  businessDate: string,
): ExposureRecord {
  return {
    oneWeekAssessment: assessment.overallCycle === 1 ? assessment.assessmentId : record.oneWeekAssessment,
    daily: assessment.overallCycle === 1
      ? record.daily
      : { businessDate, highestCycle: assessment.overallCycle },
  }
}
