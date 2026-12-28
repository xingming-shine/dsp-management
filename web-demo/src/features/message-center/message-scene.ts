import { METRIC_NAME_MAX_LENGTH } from "./demo-types"
import type { MessageMetric, MetricNames, SystemMessageRule, UpstreamMessageKind } from "./demo-types"
import presets from "./scene-presets.json"
import { formatDate } from "@/lib/date-time"

export const sources = {
  DMS: "派送系统",
  TICKET: "工单系统",
  CLAIM: "理赔系统",
  DRIVER: "司机管理系统",
  BI: "数据分析系统",
}
export const formats = { raw: "原值", percent: "百分比", fixed1: "保留 1 位小数", fixed2: "保留 2 位小数" }

// Targets are allowlisted and carry the permission of the corresponding business page.
export const webTargets = {
  none: ["无操作入口", "", ""],
  "app-guide": ["请前往 App 办理", "", ""],
  dashboard: ["实时看板", "/live-dashboard", "pickup-task"],
  pod: ["实时看板 → POD 不合规", "/live-dashboard", "pod-alert"],
  tickets: ["工单 / 问题件", "/live-dashboard", "problem-pending"],
  ticket: ["工单 / 问题件 → 对应运单详情", "/live-dashboard", "problem-due"],
  claims: ["理赔申诉查询 → 对应工单详情", "/finance/claim-appeals", "claim-supplement"],
  drivers: ["司机管理", "", "driver-registration"],
  withdrawals: ["司机提现模式管理", "/finance/driver-withdrawal-mode", "withdrawal-enable"],
  reports: ["离线看板", "/data-cockpit", "daily-report"],
} as const
export const appTargets = {
  none: ["无操作入口", ""],
  "web-guide": ["请前往 Web 办理", ""],
  tasks: ["任务", "pickup-task"],
  "pending-problems": ["问题件 → 待处理", "problem-pending"],
  "problem-case": ["问题件 → 待处理 → 对应运单详情", "problem-due"],
  "driver-review": ["待审核司机", "driver-registration"],
  "claim-web": ["提示前往 Web 端处理", "claim-supplement"],
  "withdrawal-web": ["提示前往 Web 端处理", "withdrawal-enable"],
  "live-pod": ["实时看板 → POD 不合规", "pod-alert"],
  "live-exception": ["实时看板 → 派送异常", "delivery-exception"],
  data: ["运营数据", "daily-report"],
} as const

export type Scalar = string | number | boolean
export type SceneField = { code: string; name: string; example: Scalar }
export type CardSpec = { code: string; format: keyof typeof formats; unit: string }
export type Scene = {
  version: number
  name: string
  sceneCode: string
  sourceSystem: string
  variables: SceneField[]
  metrics: SceneField[]
  supportDriverDetail: boolean
  driverMetrics: SceneField[]
  // Internal presentation and permission bindings never go into either request.
  cards: CardSpec[]
  web: keyof typeof webTargets
  app: keyof typeof appTargets
  detail: "none" | "pod-alert" | "delivery-exception" | "daily-report" | "monthly-drivers" | "driver-custom"
}
type Destinations = Pick<Scene, "web" | "app">

export const guideCopy = {
  zh: { title: "操作提示", done: "我知道了", web: "当前功能仅支持在 Web 端办理，请登录 DSP 系统 Web 端进行处理。", app: "当前功能仅支持在 App 端办理，请登录 DSP App 进行处理。" },
  en: { title: "Action required", done: "Got it", web: "This action is only available on DSP Web. Sign in to DSP Web to continue.", app: "This action is only available in the DSP app. Sign in to the app to continue." },
  es: { title: "Aviso", done: "Entendido", web: "Esta acción solo está disponible en DSP Web. Inicia sesión en DSP Web para continuar.", app: "Esta acción solo está disponible en la aplicación DSP. Inicia sesión en la aplicación para continuar." },
}

// Only an explicitly agreed cross-platform action may show a prompt.
export function terminalAction({ web, app }: Destinations, platform: "web" | "app") {
  const target = platform === "web" ? web : app
  const none = { type: null, mode: "无操作入口", description: "—", permission: "", platform } as const
  if (target === "none") return none
  if (target === "app-guide") {
    const permission = appTargets[app][1]
    return !permission || app.endsWith("-web") ? none : {
      type: "APP_GUIDE", mode: "弹窗提示", description: guideCopy.zh.app, permission, platform: "app",
    } as const
  }
  if (target === "web-guide" || target === "claim-web" || target === "withdrawal-web") {
    const permission = webTargets[web][2]
    return !permission ? none : {
      type: "WEB_GUIDE", mode: "弹窗提示", description: guideCopy.zh.web, permission, platform: "web",
    } as const
  }
  return {
    type: "OPEN_BUSINESS", mode: "页面跳转", platform,
    description: platform === "web" ? webTargets[web][0] : appTargets[app][0],
    permission: platform === "web" ? webTargets[web][2] : appTargets[app][1],
  } as const
}

// Resolve record requirements once, without turning missing IDs into a prompt.
export function publishedTargets({ web, app }: Destinations, businessId?: string): Destinations {
  const bound: Destinations = {
    web: !businessId && (web === "ticket" || web === "claims") ? "none" : web,
    app: !businessId && app === "problem-case" ? "none" : app,
  }
  if (!terminalAction(bound, "app").type) bound.app = "none"
  if (!terminalAction(bound, "web").type) bound.web = "none"
  return bound
}

export const emptyScene: Scene = {
  version: 0,
  name: "",
  sceneCode: "",
  sourceSystem: "DMS",
  variables: [],
  metrics: [],
  supportDriverDetail: false,
  driverMetrics: [],
  cards: [],
  web: "none",
  app: "none",
  detail: "none",
}

export function preset(kind: SystemMessageRule["kind"]) {
  return Object.hasOwn(presets, kind) ? presets[kind as UpstreamMessageKind] : undefined
}

export function sceneStatus(rule: SystemMessageRule) {
  if (!rule.subjectId) return "待配置"
  return rule.enabled ? "已启用" : "已禁用"
}

export function sceneOf(rule: SystemMessageRule): Scene {
  if (rule.scene) return rule.scene
  const seed = preset(rule.kind)
  if (!seed) return emptyScene
  const { sceneName, ...definition } = seed.registration
  return {
    ...definition,
    name: sceneName,
    version: 1,
    web: seed.web as Scene["web"],
    app: seed.app as Scene["app"],
    detail: definition.supportDriverDetail ? (rule.kind as Scene["detail"]) : "none",
    cards: [],
  }
}

export function sceneRegistration(s: Scene) {
  const { sourceSystem, sceneCode, variables, metrics, supportDriverDetail, driverMetrics } = s
  return { sourceSystem, sceneCode, sceneName: s.name, variables, metrics, supportDriverDetail, driverMetrics }
}

const identifier = /^[a-zA-Z0-9._:-]{1,64}$/
const keyPattern = /^[A-Z][A-Z0-9_]{0,63}$/
const timestamp = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/
function validDate(value: string) {
  const t = Date.parse(value)
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === value
  )
}
function validTime(value: string) {
  return (
    timestamp.test(value) &&
    validDate(value.slice(0, 10)) &&
    Number.isFinite(Date.parse(value)) &&
    Number(value.slice(11, 13)) < 24
  )
}

function scalar(value: unknown): value is Scalar {
  return (
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value)) ||
    (typeof value === "string" && !!value.trim())
  )
}

function record(x: unknown): x is Record<string, unknown> {
  return !!x && typeof x === "object" && !Array.isArray(x)
}
function exact(obj: Record<string, unknown>, keys: string[]) {
  return Object.keys(obj).length === keys.length && keys.every((k) => Object.hasOwn(obj, k))
}
export function sceneError(s: Scene) {
  if (typeof s.name !== "string" || !s.name.trim() || s.name.length > 80) return "请填写场景名称，最多 80 个字符。"
  if (![s.sceneCode, s.sourceSystem].every((v) => typeof v === "string" && keyPattern.test(v)))
    return "场景或来源编码无效。"
  if (typeof s.supportDriverDetail !== "boolean") return "请明确是否支持展开到司机。"
  for (const key of ["variables", "metrics", "driverMetrics"] as const) {
    const fields = s[key]
    if (!Array.isArray(fields)) return key + " 应为数组。"
    const codes = new Set<string>(),
      names = new Set<string>()
    for (const f of fields) {
      if (
        !record(f) ||
        !exact(f, ["code", "name", "example"]) ||
        typeof f.code !== "string" ||
        !/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(f.code) ||
        f.code in Object.prototype ||
        f.code === "prototype" ||
        (key === "driverMetrics" && ["driverId", "driverName"].includes(f.code)) ||
        codes.has(f.code)
      )
        return key + " 仅接受 code、name 和 example，组内编码须有效且唯一。"
      if (
        typeof f.name !== "string" ||
        !f.name ||
        f.name !== f.name.trim() ||
        /[{}\r\n]/.test(f.name) ||
        f.name.length > (key === "variables" ? 80 : METRIC_NAME_MAX_LENGTH) ||
        f.name in Object.prototype ||
        names.has(f.name)
      )
        return key + " 组内名称须有效且唯一。"
      if (!scalar(f.example)) return key + "." + f.code + " 请提供有效的示例值。"
      codes.add(f.code)
      names.add(f.name)
    }
  }
  if (s.supportDriverDetail !== s.driverMetrics.length > 0) return "司机明细指标组与展开能力不一致。"
  if (
    !Object.hasOwn(webTargets, s.web) ||
    !Object.hasOwn(appTargets, s.app) ||
    (s.web !== "none" && !terminalAction(s, "web").type) ||
    (s.app !== "none" && !terminalAction(s, "app").type) ||
    (s.app === "claim-web" && s.web !== "claims") ||
    (s.app === "withdrawal-web" && s.web !== "withdrawals")
  )
    return "接入约定的跳转目标无效。"
  if (
    !Array.isArray(s.cards) ||
    s.cards.some(
      (c, i) =>
        !c ||
        !s.metrics.some((f) => f.code === c.code) ||
        !Object.hasOwn(formats, c.format) ||
        typeof c.unit !== "string" ||
        s.cards.findIndex((x) => x.code === c.code) !== i,
    )
  )
    return "接入约定的指标显示格式无效。"
}

export type SceneValue = { code: string; value: Scalar }
export type DriverRow = { driverId: string; driverName: string; metrics: SceneValue[] }
export type DriverDetailResult = {
  coverage: "FULL" | "PARTIAL"
  drivers: DriverRow[]
  nextCursor: string | null
}

function samples(group: SceneField[]): SceneValue[] {
  return group.map(({ code, example }) => ({ code, value: example }))
}

export function valueGroupError(key: string, expected: string[], values: unknown) {
  if (!Array.isArray(values)) return key + " 应为数组，无值请传 []。"
  const missing = new Set(expected)
  for (const item of values) {
    if (!record(item) || !exact(item, ["code", "value"]) || typeof item.code !== "string" || !scalar(item.value))
      return key + " 每项只传 code 和有效的 value。"
    if (!missing.delete(item.code)) return key + " 编码未注册或重复：" + item.code
  }
  if (missing.size) return key + " 缺少编码：" + [...missing].join("、")
}

export function sceneExample(s: Scene, kind: SystemMessageRule["kind"]) {
  const seed = preset(kind)?.request
  return {
    sourceSystem: s.sourceSystem,
    sceneCode: s.sceneCode,
    eventId: seed?.eventId ?? "DSP001-EVT-100",
    occurredAt: seed?.occurredAt ?? "2026-12-09T16:00:00-05:00",
    organizationId: seed?.organizationId ?? "DSP001",
    businessId: seed?.businessId ?? "OBJ001",
    variables: samples(s.variables),
    metrics: samples(s.metrics),
    ...(s.supportDriverDetail && {
      drivers: seed && "drivers" in seed ? structuredClone(seed.drivers) : [
        { driverId: "driver-a", driverName: "Alex Rivera", metrics: samples(s.driverMetrics) },
      ],
    }),
  }
}

export type SceneEvent = Omit<ReturnType<typeof sceneExample>, "businessId" | "drivers"> & { businessId?: string; drivers?: DriverRow[] }

export function eventError(s: Scene, event: unknown) {
  if (!record(event)) return "请提交消息事件对象。"
  const hasBusinessId = Object.hasOwn(event, "businessId")
  if (hasBusinessId && (typeof event.businessId !== "string" || !identifier.test(event.businessId)))
    return "businessId 可省略。填写时请使用 1～64 位有效的业务编号。"
  const keys = [
    "sourceSystem",
    "sceneCode",
    "eventId",
    "occurredAt",
    "organizationId",
    ...(hasBusinessId ? ["businessId"] : []),
    ...(Object.hasOwn(event, "drivers") ? ["drivers"] : []),
    "variables",
    "metrics",
  ]
  if (
    !exact(event, keys) ||
    event.sourceSystem !== s.sourceSystem ||
    event.sceneCode !== s.sceneCode ||
    ![event.eventId, event.organizationId].every(
      (v) => typeof v === "string" && identifier.test(v),
    ) ||
    typeof event.occurredAt !== "string" ||
    !validTime(event.occurredAt)
  )
    return "请检查事件公共字段、正文变量、卡片值和可选的司机明细。"
  for (const key of ["variables", "metrics"] as const) {
    const error = valueGroupError(
      key,
      s[key].map((f) => f.code),
      event[key],
    )
    if (error) return error
  }
  if (!Object.hasOwn(event, "drivers")) return
  if (!Array.isArray(event.drivers)) return "drivers 应为数组，无明细可省略或传 []。"
  if (!s.supportDriverDetail && event.drivers.length) return "该场景不支持上报司机明细。"
  const ids = new Set<string>()
  const codes = s.driverMetrics.map(field => field.code)
  for (const [index, row] of event.drivers.entries()) {
    const key = "drivers[" + index + "]"
    if (!record(row) || !exact(row, ["driverId", "driverName", "metrics"]) ||
        typeof row.driverId !== "string" || !row.driverId.trim() ||
        typeof row.driverName !== "string" || !row.driverName.trim())
      return key + " 请提供非空的 driverId、driverName 和完整的 metrics。"
    if (ids.has(row.driverId)) return key + " 司机编号重复。"
    ids.add(row.driverId)
    const error = valueGroupError(key + ".metrics", codes, row.metrics)
    if (error) return error
  }
}

// Values are scoped by group. Registration examples are only used for previews and generated requests.
export function sceneContent(
  rule: SystemMessageRule,
  s: Scene,
  base = rule.content,
  event?: SceneEvent,
) {
  const preview = event ? undefined : preset(rule.kind)
  const variables = new Map(event?.variables.map(({ code, value }) => [code, value]))
  const cards = new Map(event?.metrics.map(({ code, value }) => [code, value]))
  const vars: Record<string, string> = Object.create(null)
  for (const f of s.variables) {
    const value = event ? variables.get(f.code)! : f.example
    vars[f.name] = (preview && base.sampleVariables[f.name]) ?? String(value)
  }
  const metrics: MessageMetric[] = s.metrics.map((f) => {
    const original = preview && base.metrics.find((m) => m.code === f.code)
    if (original) return original
    const card = s.cards.find((c) => c.code === f.code)
    const raw = event ? cards.get(f.code)! : f.example
    let value: string | number = typeof raw === "boolean" ? String(raw) : raw
    if (typeof raw === "string" && validDate(raw)) value = formatDate(raw)
    if (card && typeof raw === "number" && card.format !== "raw") {
      value = card.format === "percent" ? raw + "%" : raw.toFixed(card.format === "fixed1" ? 1 : 2)
    }
    return { code: f.code, label: f.name, value: card?.unit ? value + " " + card.unit : value }
  })
  return {
    ...base,
    webEntry: s.web === "none" ? "" : webTargets[s.web][0],
    appEntry: s.app === "none" ? "" : appTargets[s.app][0],
    metrics,
    sampleVariables: vars,
    driverFields: s.driverMetrics.map((f) => f.code),
  }
}

export function sceneMetricKeys(s: Scene): MetricNames {
  const names = (group: SceneField[]) =>
    Object.fromEntries(group.map((f) => [f.code, { zh: f.name, en: "", es: "" }]))
  return { summary: names(s.metrics), drivers: names(s.driverMetrics) }
}

export function newRule(kind: SystemMessageRule["kind"]): SystemMessageRule {
  const blank = { title: "", body: "" }
  return {
    kind,
    name: "",
    scene: emptyScene,
    subjectId: "",
    description: "",
    trigger: "",
    referenceFrequency: "",
    referenceTime: "",
    title: "",
    body: "",
    translations: { zh: blank, en: blank, es: blank },
    targetScope: "all",
    organizationIds: [],
    roleIds: [],
    recipients: "",
    enabled: false,
    delayDuringRest: false,
    allowDriverDrill: false,
    supportsDriverDrill: false,
    metricNames: { summary: {}, drivers: {} },
    variables: [],
    content: { dimension: "", webEntry: "", appEntry: "", sampleVariables: {}, metrics: [], driverFields: [] },
  }
}

// The server owns the integration contract. The editor only checks for stale versions.
export function sceneVersions(scene: Scene, definitionVersion = 1) {
  return { version: scene.version, definitionVersion }
}
