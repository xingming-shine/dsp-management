import type { AlertCycle, AssessmentMetric, FleetAssessment } from "./assessment"

export const scoreMetricCode = "operations_total_score"

const demoMetrics = [
  [scoreMetricCode, "运营总分", "Overall operations score", 81.5, "≥85"],
  ["pickup_rate", "领件率", "Pickup rate", 0.948, "≥97%"],
  ["delivery_2400_rate", "2400妥投率", "2400 delivery rate", 0.926, "≥96%"],
  ["delivery_4800_rate", "4800妥投率", "4800 delivery rate", 0.957, "≥98%"],
  ["tracking_lapse_rate", "断更率", "Tracking lapse rate", 0.0234, "≤1.5%"],
  ["false_delivery_rate", "虚假签收率", "False delivery rate", 0.0018, "≤0.1%"],
  ["valid_complaint_rate", "有效客诉率", "Valid complaint rate", 0.0034, "≤0.2%"],
  ["high_scoring_driver_share", "高分司机占比", "High-scoring driver share", 0.684, "≥75%"],
  ["driver_attendance_rate_3_to_5_star", "3/4/5星司机出勤率", "3/4/5-star driver attendance rate", 0.786, "≥85%"],
] as const

export const englishMetricNames = new Map<string, string>(
  demoMetrics.map(([code, , english]) => [code, english]),
)

function metric(index: number, consecutiveWeeks: AlertCycle): AssessmentMetric {
  const [metricCode, metricName, , currentValue, targetValue] = demoMetrics[index]
  return { metricCode, metricName, currentValue, targetValue, consecutiveWeeks }
}

const oneWeek = [metric(0, 1), metric(1, 1), metric(8, 1)]
const twoWeeks = [metric(0, 2), metric(2, 2), metric(4, 1), metric(8, 1)]
const threeWeeks = [metric(0, 3), metric(3, 3), metric(5, 2), metric(8, 1)]

const lastDay = "2026-12-06"
const nextDay = "2026-12-07"
const nextRelease = "2026-12-09"
const defaultPeriod = {
  assessmentWeek: "W48",
  periodEnd: "2026-11-29",
}

export type Scenario = {
  label: string
  date: string
  result: FleetAssessment | null
}

export const scenarios = {
  normal: { label: "0 周 · 不提醒", date: lastDay, result: { overallCycle: 0, metrics: [] } },
  one: { label: "1 周 · 考核提醒", date: lastDay, result: { ...defaultPeriod, overallCycle: 1, metrics: oneWeek } },
  two: { label: "2 周 · 考核预警", date: lastDay, result: { ...defaultPeriod, overallCycle: 2, metrics: twoWeeks } },
  three: { label: "3 周 · 清退风险", date: lastDay, result: { ...defaultPeriod, overallCycle: 3, metrics: threeWeeks } },
  oneEnded: { label: "1 周 · 整改已截止", date: nextDay, result: { ...defaultPeriod, overallCycle: 1, metrics: oneWeek } },
  twoEnded: { label: "2 周 · 整改已截止", date: nextDay, result: { ...defaultPeriod, overallCycle: 2, metrics: twoWeeks } },
  threePending: { label: "3 周 · 新一期未发布", date: nextDay, result: { ...defaultPeriod, overallCycle: 3, metrics: threeWeeks } },
  long: {
    label: "全部 9 项未达标",
    date: lastDay,
    result: { ...defaultPeriod, overallCycle: 2, metrics: demoMetrics.map((_, index) => metric(index, index % 3 === 0 ? 2 : 1)) },
  },
  missing: { label: "指标详情暂缺", date: lastDay, result: { ...defaultPeriod, overallCycle: 2, metrics: [] } },
  unavailable: { label: "查询失败", date: lastDay, result: null },
  newRelease: {
    label: "W49 · 新一期发布",
    date: nextRelease,
    result: {
      assessmentWeek: "W49",
      periodEnd: "2026-12-06",
      overallCycle: 1,
      metrics: [{ ...metric(0, 1), currentValue: 82.4 }, metric(1, 1)],
    },
  },
  legacy: {
    label: "历史响应 · 周号与部分数值暂缺",
    date: lastDay,
    result: {
      periodEnd: defaultPeriod.periodEnd,
      overallCycle: 2,
      metrics: [
        { ...metric(0, 2), currentValue: 0 },
        { ...metric(2, 1), currentValue: null, targetValue: null },
      ],
    },
  },
  invalid: {
    label: "关键字段无效",
    date: lastDay,
    result: { ...defaultPeriod, periodEnd: "2026-11-31", overallCycle: 2, metrics: twoWeeks },
  },
} satisfies Record<string, Scenario>

export type ScenarioId = keyof typeof scenarios

export function getDemoAssessment(fleetId: string, scenario: Scenario): FleetAssessment | null {
  if (!scenario.result || scenario.result.overallCycle === 0) return scenario.result
  const week = scenario.result.assessmentWeek ?? defaultPeriod.assessmentWeek
  return { ...scenario.result, assessmentId: `${fleetId}-2026-${week}` }
}
