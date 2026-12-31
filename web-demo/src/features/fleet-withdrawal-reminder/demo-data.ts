import type { AlertCycle, AssessmentMetric, AssessmentPeriod, FleetAssessment } from "./assessment"

export const scoreMetricCode = "operations_total_score"

const demoMetrics = [
  [scoreMetricCode, "运营总分", "Overall operations score", 81.5, "≥85"],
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

const [score, delivery24, delivery48, lapse, falseDelivery, , , attendance] = demoMetrics

function metric(definition: typeof demoMetrics[number], consecutiveWeeks: AlertCycle): AssessmentMetric {
  const [metricCode, metricName, , currentValue, targetValue] = definition
  return { metricCode, metricName, currentValue, targetValue, consecutiveWeeks }
}

const oneWeek = [metric(score, 1), metric(attendance, 1)]
const twoWeeks = [metric(score, 2), metric(delivery24, 2), metric(lapse, 1), metric(attendance, 1)]
const threeWeeks = [metric(score, 3), metric(delivery48, 3), metric(falseDelivery, 2), metric(attendance, 1)]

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
  previouslyShown?: AssessmentPeriod
}

export const scenarios = {
  normal: { label: "0 周 · 不提醒", date: lastDay, result: { overallCycle: 0, metrics: [] } },
  pickupOnly: { label: "仅领件率未达标", date: lastDay, result: { overallCycle: 0, metrics: [] } },
  mixed: {
    label: "领件率 3 周、断更率 1 周",
    date: lastDay,
    result: { ...defaultPeriod, overallCycle: 1, metrics: [metric(lapse, 1)] },
  },
  one: { label: "1 周 · 考核提醒", date: lastDay, result: { ...defaultPeriod, overallCycle: 1, metrics: oneWeek } },
  two: { label: "2 周 · 考核预警", date: lastDay, result: { ...defaultPeriod, overallCycle: 2, metrics: twoWeeks } },
  three: { label: "3 周 · 清退风险", date: lastDay, result: { ...defaultPeriod, overallCycle: 3, metrics: threeWeeks } },
  samePeriod: {
    label: "同一期已提醒",
    date: lastDay,
    previouslyShown: defaultPeriod,
    result: { ...defaultPeriod, overallCycle: 1, metrics: oneWeek },
  },
  sameWeekNextYear: {
    label: "跨年同周号",
    date: lastDay,
    previouslyShown: { assessmentWeek: "W48", periodEnd: "2025-11-30" },
    result: { ...defaultPeriod, overallCycle: 1, metrics: oneWeek },
  },
  oneEnded: { label: "1 周 · 整改已截止", date: nextDay, result: { ...defaultPeriod, overallCycle: 1, metrics: oneWeek } },
  twoEnded: { label: "2 周 · 整改已截止", date: nextDay, result: { ...defaultPeriod, overallCycle: 2, metrics: twoWeeks } },
  threePending: { label: "3 周 · 新一期未发布", date: nextDay, result: { ...defaultPeriod, overallCycle: 3, metrics: threeWeeks } },
  long: {
    label: "全部 8 项未达标",
    date: lastDay,
    result: { ...defaultPeriod, overallCycle: 2, metrics: demoMetrics.map((item, index) => metric(item, index % 3 === 0 ? 2 : 1)) },
  },
  missing: { label: "指标详情暂缺", date: lastDay, result: { ...defaultPeriod, overallCycle: 2, metrics: [] } },
  riskWithoutDate: {
    label: "3 周 · 无结束日及明细",
    date: lastDay,
    result: { assessmentWeek: defaultPeriod.assessmentWeek, overallCycle: 3, metrics: [] },
  },
  unavailable: { label: "查询失败", date: lastDay, result: null },
  newRelease: {
    label: "W49 · 新一期发布",
    date: nextRelease,
    result: {
      assessmentWeek: "W49",
      periodEnd: "2026-12-06",
      overallCycle: 1,
      metrics: [{ ...metric(score, 1), currentValue: 82.4 }, metric(attendance, 1)],
    },
  },
  missingWeek: {
    label: "考核周号缺失",
    date: lastDay,
    result: { periodEnd: defaultPeriod.periodEnd, overallCycle: 2, metrics: twoWeeks },
  },
  partial: {
    label: "周号有效，部分数值暂缺",
    date: lastDay,
    result: {
      ...defaultPeriod,
      overallCycle: 2,
      metrics: [
        { ...metric(score, 2), currentValue: 0 },
        { ...metric(delivery24, 1), currentValue: null, targetValue: null },
      ],
    },
  },
  invalid: {
    label: "统计结束日无效",
    date: lastDay,
    result: { ...defaultPeriod, periodEnd: "2026-11-31", overallCycle: 2, metrics: twoWeeks },
  },
} satisfies Record<string, Scenario>

export type ScenarioId = keyof typeof scenarios
