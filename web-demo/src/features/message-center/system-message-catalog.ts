import { roleCatalog } from "@/features/system-management/role-policy-data"
import { defaultMetricNames, systemMessageTranslations } from "./system-message-translations"
import type { MessageMetric, MessageSubject, SystemMessageRule, SystemVariableRange, UpstreamMessageKind } from "./demo-types"

type Scene = {
  subjectKey: keyof typeof subjectSeeds
  title: string
  body: string
  trigger: string
  roleIds: string[]
  dimension: string
  destination: readonly [web: string, app: string]
  delayDuringRest: boolean
  drill?: true
  sample?: Record<string, string>
  metrics?: MessageMetric[]
  driverFields?: string[]
}

const subjectSeeds = {
  monitoring: { id: "0eccc03d-bffb-42e9-aa2e-62909544e24a", names: { zh: "日常工作监控", en: "Daily Operations Monitoring", es: "Seguimiento de operaciones diarias" } },
  problems: { id: "0c5eddef-147c-4515-b572-d930a1b36ea1", names: { zh: "问题件/工单待办", en: "Problem Cases & Pending Tickets", es: "Incidencias y casos pendientes" } },
  claims: { id: "7efb92d8-470b-400e-a624-5a5e9bc999d0", names: { zh: "理赔申诉通知", en: "Claim Appeal Notices", es: "Avisos de apelaciones de reclamaciones" } },
  drivers: { id: "16273d91-b7ea-4798-b7e5-becd284fccd8", names: { zh: "司机管理通知", en: "Driver Management Notices", es: "Avisos de gestión de conductores" } },
  reports: { id: "fd950bc8-3103-48c6-bc5b-b904f513eae0", names: { zh: "运营报表", en: "Operations Reports", es: "Informes operativos" } },
}

export const DEFAULT_MANUAL_SUBJECT_ID = "b4c8f1a0-7b34-4d19-8ce1-6f18a534d290"

export const initialMessageSubjects: MessageSubject[] = [
  ...Object.values(subjectSeeds).map((subject, index) => ({ ...subject, enabled: true, sortOrder: index + 1 })),
  {
    id: DEFAULT_MANUAL_SUBJECT_ID,
    names: { zh: "GOFO 小喇叭", en: "GOFO Updates", es: "Novedades de GOFO" },
    enabled: true,
    sortOrder: 6,
  },
]

const legacySubjectIds = new Map(Object.entries(subjectSeeds).map(([key, { id }]) => [key, id]))
const defaultAvatars = new Map(Object.entries(subjectSeeds).map(([key, { id }]) => [id, `/message-subject-avatars/${key}.svg`]))
defaultAvatars.set(DEFAULT_MANUAL_SUBJECT_ID, "/message-subject-avatars/gofo-speaker.svg")

export function canonicalSubjectId(id: string) {
  return legacySubjectIds.get(id) ?? id
}

export function defaultSubjectAvatar(id: string) {
  return defaultAvatars.get(id)
}

const manager = ["role-manager"]
const leadership = ["role-manager", "role-owner"]
const support = ["role-manager", "role-support"]
const finance = ["role-manager", "role-finance"]
const board = ["实时看板", "实时看板"] as const
const reports = ["离线看板", "运营数据"] as const
const webOnly = "提示前往 Web 端处理"
const appeal = ["理赔申诉查询 → 对应工单详情", webOnly] as const
const driverReview = ["司机管理", "待审核司机"] as const
const withdrawal = ["司机提现模式管理", webOnly] as const
const reviewMetrics = [{ label: "待审核司机合计", value: 3 }]
const periodMetrics: MessageMetric[] = [
  { label: "总分", value: 91.6 }, { label: "站点内排名", value: "4 / 12" },
  { label: "2400妥投率", value: "94.6%" }, { label: "4800妥投率", value: "97.2%" },
  { label: "DSP断更率", value: "0.8%" }, { label: "虚假签收率", value: "0.1%" },
  { label: "有效客诉率", value: "0.4%" }, { label: "高分司机占比", value: "76%" },
  { label: "3/4/5星司机出勤率", value: "93%" },
]

export const exceptionReasons = [
  ["收件人拒收", "Recipient refused"],
  ["无法投递", "Unable to deliver"],
  ["地址错误/不详", "Invalid or incomplete address"],
  ["无法进入", "No access"],
  ["商业地址关门", "Business closed"],
] as const

const referenceSchedules: Record<UpstreamMessageKind, { frequency: string; time: string }> = {
  "pickup-task": { frequency: "推送任务触发", time: "推送任务触发" },
  "problem-pending": { frequency: "问题件状态变更触发", time: "问题件状态变更触发" },
  "problem-due": { frequency: "待处理问题件剩余时长不足时触发", time: "待处理问题件剩余时长不足时触发" },
  "claim-supplement": { frequency: "理赔申诉工单状态变更触发", time: "理赔申诉工单状态变更触发" },
  "claim-due": { frequency: "待补充材料的理赔申诉工单时长不足时触发", time: "待补充材料的理赔申诉工单时长不足时触发" },
  "driver-registration": { frequency: "司机提交新注册申请，并分配给了当前DSP车队", time: "司机提交新注册申请，并分配给了当前DSP车队" },
  "driver-update": { frequency: "在职司机提交了【资料变更】的待审核记录", time: "在职司机提交了【资料变更】的待审核记录" },
  "withdrawal-enable": { frequency: "司机提交了开通提现模式的申请", time: "司机提交了开通提现模式的申请" },
  "withdrawal-disable": { frequency: "司机提交了关闭提现模式的申请", time: "司机提交了关闭提现模式的申请" },
  "pod-alert": { frequency: "每日2次，数据为0不推送", time: "所在站点所属时区的本地时间16:00/20:00" },
  "delivery-exception": { frequency: "每日2次，数据为0不推送", time: "所在站点所属时区的本地时间16:00/20:00" },
  "daily-report": { frequency: "每日1次", time: "北京时间22:00点" },
  "weekly-report": { frequency: "每周1次", time: "北京时间周四的00:00点" },
  "monthly-report": { frequency: "每月1次", time: "北京时间每月8号的00:00点" },
  "monthly-drivers": { frequency: "每月1次", time: "北京时间每月6号的00:00点" },
}

const scenes: Record<UpstreamMessageKind, Scene> = {
  "pickup-task": {
    subjectKey: "monitoring", title: "车队有新的领件任务",
    body: "站点已经推送新的领件任务，请及时分配任务。",
    trigger: "站点成功下发领件任务", roleIds: manager, dimension: "车队 × 领件批次 × 路区",
    destination: ["实时看板", "任务"], delayDuringRest: false,
    metrics: [{ label: "应领件量", value: 240 }, { label: "派送日期", value: "12/09/2026" }, { label: "路区", value: "JAM-12" }],
  },
  "problem-pending": {
    subjectKey: "problems", title: "新的待举证/申诉的问题件",
    body: "问题件{运单号}需要进行举证/申诉，剩余处理时长{剩余时长}，问题件类型{问题类型}，司机{司机}，请及时处理。",
    trigger: "问题件状态变更为待 DSP 举证或申诉", roleIds: support, dimension: "单运单问题件＋车队待办汇总",
    destination: ["工单 / 问题件", "问题件 → 待处理"], delayDuringRest: true,
    sample: { 运单号: "GOFO123456", 剩余时长: "16 小时", 问题类型: "无法进入", 司机: "Alex Rivera" },
    metrics: [{ label: "待处理问题件合计", value: 23 }, { label: "最短剩余时效", value: "8 小时" }],
  },
  "problem-due": {
    subjectKey: "problems", title: "问题件超时提醒",
    body: "问题件{运单号}的举证/申诉时长已不足10h，问题件类型{问题类型}，司机{司机}，请及时处理。",
    trigger: "待处理问题件命中剩余时效预警条件", roleIds: support, dimension: "单运单问题件＋车队待办汇总",
    destination: ["工单 / 问题件 → 对应运单详情", "问题件 → 待处理 → 对应运单详情"], delayDuringRest: false,
    sample: { 运单号: "GOFO123456", 剩余时长: "8 小时", 问题类型: "无法进入", 司机: "Alex Rivera" },
    metrics: [{ label: "待处理问题件合计", value: 23 }, { label: "最短剩余时效", value: "8 小时" }],
  },
  "claim-supplement": {
    subjectKey: "claims", title: "理赔申诉需补充材料",
    body: "您的理赔申诉{申诉工单号}需要补充材料，请及时处理。",
    trigger: "理赔申诉变为待补充材料", roleIds: finance, dimension: "单申诉工单",
    destination: appeal, delayDuringRest: true, sample: { 申诉工单号: "AP20261209904" },
  },
  "claim-due": {
    subjectKey: "claims", title: "理赔申诉超时提醒",
    body: "您的理赔申诉{申诉工单号}材料补充时间已不足10小时。即将超时，请尽快处理。",
    trigger: "待补充材料的申诉工单命中剩余时效预警条件", roleIds: finance, dimension: "单申诉工单",
    destination: appeal, delayDuringRest: false, sample: { 申诉工单号: "AP20261209904", 剩余时长: "8 小时" },
  },
  "driver-registration": {
    subjectKey: "drivers", title: "司机注册申请", body: "{司机}提交了新的司机注册申请，请及时审核处理。",
    trigger: "新司机注册申请分配给车队并生成待审核记录", roleIds: leadership, dimension: "单司机 × 注册申请＋车队待审汇总",
    destination: driverReview, delayDuringRest: true, sample: { 司机: "Alex Rivera" }, metrics: reviewMetrics,
  },
  "driver-update": {
    subjectKey: "drivers", title: "司机资料变更申请", body: "{司机}提交了新的司机资料，请及时审核处理。",
    trigger: "在职司机资料变更申请生成待审核记录", roleIds: leadership, dimension: "单司机 × 资料变更申请＋车队待审汇总",
    destination: driverReview, delayDuringRest: true, sample: { 司机: "Alex Rivera" }, metrics: reviewMetrics,
  },
  "withdrawal-enable": {
    subjectKey: "drivers", title: "司机提现模式开通申请", body: "{司机}提交了开通提现模式的申请，请及时审核处理。",
    trigger: "司机开通提现模式申请进入 DSP 待审", roleIds: leadership, dimension: "单司机 × 开通申请＋车队待审汇总",
    destination: withdrawal, delayDuringRest: true, sample: { 司机: "Alex Rivera" }, metrics: reviewMetrics,
  },
  "withdrawal-disable": {
    subjectKey: "drivers", title: "司机提现模式关闭申请", body: "{司机}提交了关闭提现模式的申请，请及时审核处理。",
    trigger: "司机关闭提现模式申请进入 DSP 待审", roleIds: leadership, dimension: "单司机 × 关闭申请＋车队待审汇总",
    destination: withdrawal, delayDuringRest: true, sample: { 司机: "Jordan Lee" }, metrics: reviewMetrics,
  },
  "pod-alert": {
    subjectKey: "monitoring", title: "POD不合规提醒", body: "24h内签收的包裹中有{异常量}个包裹POD不合规，请注意关注。",
    trigger: "到达统计节点，且统计窗口内 POD 不合规量大于零", roleIds: manager, dimension: "车队 × 统计窗口 → 司机",
    destination: ["实时看板 → POD 不合规", "实时看板 → POD 不合规"], delayDuringRest: true, drill: true, sample: { 异常量: "7" },
    driverFields: ["POD不合规量"],
  },
  "delivery-exception": {
    subjectKey: "monitoring", title: "派送异常提醒", body: "今日派送截至当前，存在{异常量}个包裹派送异常。",
    trigger: "到达统计节点，且当日已登记派送异常量大于零", roleIds: manager, dimension: "车队 × 统计窗口 → 司机",
    destination: [board[0], "实时看板 → 派送异常"], delayDuringRest: true, drill: true, sample: { 异常量: "13" },
    metrics: exceptionReasons.map(([label, labelEn], index) => ({ label, labelEn, value: [3, 3, 2, 3, 2][index] })),
    driverFields: ["派送异常量", ...exceptionReasons.map(([label]) => label)],
  },
  "daily-report": {
    subjectKey: "reports", title: "日度车队运营数据", body: "昨日{统计周期}车队运营数据已更新，请注意查收，更新时间{更新时间}。",
    trigger: "T-1 日车队运营数据就绪，命中日报发送节点", roleIds: leadership, dimension: "车队 × 日 → 司机",
    destination: reports, delayDuringRest: true, drill: true, sample: { 统计周期: "12/08/2026", 更新时间: "12/09/2026 22:00:00" },
    metrics: [
      { label: "领件量", value: 500 }, { label: "妥投量", value: 471 }, { label: "当日领件率", value: "96%" },
      { label: "2400妥投率", value: "94.2%" }, { label: "4800妥投率", value: "96.2%" },
      { label: "72H完结率", value: "98%" }, { label: "DSP断更率", value: "1%" },
      { label: "虚假签收率", value: "0.2%" }, { label: "DSP疑似丢失数", value: 2 },
    ],
    driverFields: ["领件量", "妥投量", "当日领件率", "2400妥投率", "4800妥投率", "72H完结率", "DSP断更率", "虚假签收率", "DSP疑似丢失数"],
  },
  "weekly-report": {
    subjectKey: "reports", title: "周度车队运营数据", body: "{统计周期}车队运营数据已更新，请注意查收，更新时间{更新时间}。",
    trigger: "上周车队运营数据就绪，命中周报发送节点", roleIds: leadership, dimension: "车队 × 周",
    destination: reports, delayDuringRest: true, sample: { 统计周期: "W49（11/30/2026 – 12/06/2026）", 更新时间: "12/09/2026 11:00:00" },
    metrics: periodMetrics,
  },
  "monthly-report": {
    subjectKey: "reports", title: "月度车队运营数据", body: "{统计周期}车队运营数据已更新，请注意查收，更新时间{更新时间}。",
    trigger: "上月车队运营数据就绪，命中月报发送节点", roleIds: leadership, dimension: "车队 × 月",
    destination: reports, delayDuringRest: true, sample: { 统计周期: "11/2026", 更新时间: "12/08/2026 10:00:00" },
    metrics: periodMetrics,
  },
  "monthly-drivers": {
    subjectKey: "reports", title: "月度司机表现数据", body: "{统计周期}司机表现数据已更新，请注意查收，更新时间{更新时间}。",
    trigger: "上月司机表现数据就绪，命中月报发送节点", roleIds: leadership, dimension: "车队 × 月 → 司机",
    destination: reports, delayDuringRest: true, drill: true, sample: { 统计周期: "11/2026", 更新时间: "12/06/2026 10:00:00" },
    metrics: [{ label: "派件司机人数", value: 2 }, { label: "活跃司机人数", value: 2 }, { label: "派件司机平均星级", value: 4.5 }, { label: "派件司机平均分数", value: 89 }],
    driverFields: ["星级", "得分", "红线行为量", "领件量", "妥投量", "司机客诉量", "司机断更量"],
  },
}

export function systemRecipientRoleLabel(roleIds: string[]) {
  return roleIds.map((id) => roleCatalog.find((role) => role.id === id)?.name).filter(Boolean).join("、")
}

export function upstreamRules(): SystemMessageRule[] {
  return Object.entries(scenes).map(([key, scene]) => {
    const kind = key as UpstreamMessageKind
    const { en, es } = systemMessageTranslations[kind]
    return {
      kind,
      subjectId: subjectSeeds[scene.subjectKey].id,
      name: scene.title,
      title: scene.title,
      body: scene.body,
      trigger: scene.trigger,
      description: scene.trigger,
      roleIds: scene.roleIds,
      recipients: systemRecipientRoleLabel(scene.roleIds),
      translations: {
        zh: { title: scene.title, body: scene.body },
        en: { title: en[0], body: en[1] },
        es: { title: es[0], body: es[1] },
      },
      metricNames: defaultMetricNames(scene.metrics, scene.driverFields),
      referenceFrequency: referenceSchedules[key as UpstreamMessageKind].frequency,
      referenceTime: referenceSchedules[key as UpstreamMessageKind].time,
      variables: Object.keys(scene.sample ?? {}),
      supportsDriverDrill: Boolean(scene.drill),
      allowDriverDrill: Boolean(scene.drill),
      enabled: true,
      delayDuringRest: scene.delayDuringRest,
      targetScope: "all",
      organizationIds: [],
      content: {
        dimension: scene.dimension, webEntry: scene.destination[0], appEntry: scene.destination[1],
        sampleVariables: scene.sample ?? {},
        metrics: scene.metrics ?? [],
        driverFields: scene.driverFields ?? [],
      },
    }
  })
}

export function normalizeSystemTemplate(template: string) {
  return template.replace(/【\{([^{}\n]+)\}】/g, "{$1}")
}

export function systemCopy(template: string, variables: Record<string, string>) {
  return systemCopyWithRanges(template, variables).text
}

export function systemCopyWithRanges(template: string, variables: Record<string, string>) {
  const source = normalizeSystemTemplate(template)
  const ranges: SystemVariableRange[] = []
  let text = ""
  let cursor = 0
  for (const match of source.matchAll(/\{([^{}\n]+)\}/g)) {
    const index = match.index!
    text += source.slice(cursor, index)
    const value = Object.hasOwn(variables, match[1]) ? variables[match[1]] : undefined
    if (value) ranges.push({ start: text.length, end: text.length + value.length })
    text += value ?? match[0]
    cursor = index + match[0].length
  }
  return { text: text + source.slice(cursor), ranges }
}
