import { systemDemoKinds, type DemoDriver, type SystemMessageContent, type SystemMessageDetails, type SystemMessageRule } from "./demo-types"
import { systemDemoEvent } from "./system-demo-events"
import { systemCopyWithRanges } from "./system-message-catalog"

type InboxPreviewEvent = {
  variables: Record<string, string>
  titleEn: string
  bodyEn: string
  system: Omit<SystemMessageContent, "subject" | "allowDriverDrill">
  details?: SystemMessageDetails
}

const englishCopy: Record<SystemMessageRule["kind"], readonly [string, string]> = {
  "pickup-task": ["New fleet pickup task", "The station assigned a new pickup batch. Allocate the parcels to your drivers."],
  "problem-pending": ["New problem case needs evidence", "Provide evidence or appeal this waybill before the deadline."],
  "problem-due": ["Problem case deadline approaching", "This waybill is nearing its evidence or appeal deadline."],
  "claim-supplement": ["Claim appeal needs more evidence", "Open the appeal on DSP Web to add the requested documents."],
  "claim-due": ["Claim appeal deadline approaching", "Complete the requested documents in DSP Web before the deadline."],
  "driver-registration": ["Driver registration application", "Review the new driver's application for your fleet."],
  "driver-update": ["Driver profile update request", "Review a driver's changes to their registered profile."],
  "withdrawal-enable": ["Request to enable driver withdrawals", "Review the driver's request to enable withdrawal mode in DSP Web."],
  "withdrawal-disable": ["Request to disable driver withdrawals", "Review the driver's request to disable withdrawal mode in DSP Web."],
  "pod-alert": ["Non-compliant proof of delivery", "Review the POD exceptions recorded in this reporting window."],
  "delivery-exception": ["Delivery exception alert", "Review the recorded delivery exceptions for this reporting window."],
  "daily-report": ["Daily fleet operations report", "The latest daily fleet performance figures are available."],
  "weekly-report": ["Weekly fleet operations report", "The weekly fleet report and station ranking are available."],
  "monthly-report": ["Monthly fleet operations report", "The monthly fleet results are available."],
  "monthly-drivers": ["Monthly driver performance report", "Review the driver's monthly performance indicators."],
}

const legacyPreviewBodies: Partial<Record<SystemMessageRule["kind"], string>> = {
  "problem-pending": "问题件 {运单号} 需要举证或申诉，剩余 {剩余时长}。问题类型为{问题类型}，司机为 {司机}，请及时处理。",
  "problem-due": "问题件 {运单号} 的举证或申诉时间剩余 {剩余时长}。问题类型为{问题类型}，司机为 {司机}，请及时处理。",
  "claim-supplement": "理赔申诉 {申诉工单号} 需要补充材料，请及时处理。",
  "claim-due": "理赔申诉 {申诉工单号} 的材料补充时间剩余 {剩余时长}，请尽快处理。",
  "driver-registration": "{司机} 提交了新的司机注册申请，请及时审核。",
  "driver-update": "{司机} 提交了司机资料变更申请，请及时审核。",
  "withdrawal-enable": "{司机} 提交了开通提现模式的申请，请及时审核。",
  "withdrawal-disable": "{司机} 提交了关闭提现模式的申请，请及时审核。",
  "pod-alert": "本次统计窗口内有 {异常量} 个签收包裹 POD 不合规，请关注。",
  "delivery-exception": "今日截至本次统计，有 {异常量} 个包裹登记派送异常。",
  "daily-report": "{统计周期} 的车队运营数据已更新，请查收。更新时间 {更新时间}。",
  "weekly-report": "{统计周期} 的车队运营数据已更新，请查收。更新时间 {更新时间}。",
  "monthly-report": "{统计周期} 的车队运营数据已更新，请查收。更新时间 {更新时间}。",
  "monthly-drivers": "{统计周期} 的司机表现数据已更新，请查收。更新时间 {更新时间}。",
}

export function legacyPreviewBodyRanges(kind: SystemMessageRule["kind"], body: string) {
  const template = legacyPreviewBodies[kind]
  if (!template) return undefined
  const names: string[] = []
  const pattern = template.split(/(\{[^{}]+\})/).map((part, index) => {
    if (index % 2 === 0) return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    names.push(part.slice(1, -1))
    return "(.+?)"
  }).join("")
  const match = body.match(new RegExp(`^${pattern}$`, "s"))
  if (match) return systemCopyWithRanges(template, Object.fromEntries(names.map((name, index) => [name, match[index + 1]]))).ranges
}

export function inboxPreviewEvent(rule: SystemMessageRule, organizationId: string, drivers: DemoDriver[], id: string, variant: number): InboxPreviewEvent {
  if (rule.kind.startsWith("scene:")) throw new Error("自定义场景使用配置示例")
  const previewKind = systemDemoKinds.find((kind) => kind === rule.kind)
  const event = previewKind && systemDemoEvent(previewKind, organizationId, drivers)
  if (event) {
    const url = new URL(event.webPath, "http://preview.invalid")
    for (const key of ["problemMessage", "exceptionMessage"]) {
      if (url.searchParams.has(key)) url.searchParams.set(key, id)
    }
    return {
      variables: event.variables, titleEn: event.titleEn, bodyEn: event.bodyEn, details: event.details,
      system: { businessId: event.businessId, appAction: event.appAction, metrics: event.metrics, webPath: `${url.pathname}${url.search}`, snapshot: event.snapshot },
    }
  }

  const { kind, content, allowDriverDrill } = rule
  const variables = { ...content.sampleVariables }
  const driver = drivers[variant % drivers.length]
  if (driver && variables.司机) variables.司机 = driver.name
  if (variables.剩余时长 && variant === 1) variables.剩余时长 = "12 小时"
  const report = kind.endsWith("-report") || kind === "monthly-drivers"
  const withdrawal = kind.startsWith("withdrawal-")
  const claim = kind.startsWith("claim-")
  const live = kind === "pickup-task" || kind.startsWith("problem-") || kind === "pod-alert" || kind === "delivery-exception"
  const [titleEn, bodyEn] = englishCopy[kind]
  const webRoute = report ? "/data-cockpit" : withdrawal ? "/finance/driver-withdrawal-mode" : claim ? "/finance/claim-appeals" : live ? "/live-dashboard" : ""
  const webPath = webRoute ? `${webRoute}?${new URLSearchParams({ org: organizationId })}` : ""
  const metrics = content.metrics
  const appAction = withdrawal || claim ? "web-guide" : allowDriverDrill ? "driver-drill" : report ? "operations" : "summary"
  const driverRows = allowDriverDrill ? drivers.map(({ id, name }, index) => {
    const twoDrivers = drivers.length > 1
    const values: Record<string, string | number> = kind === "pod-alert" ? {
      POD不合规量: twoDrivers ? (index === 0 ? 4 : 3) : 7,
    } : kind === "daily-report" ? {
      领件量: twoDrivers ? (index === 0 ? 240 : 260) : 500,
      妥投量: twoDrivers ? (index === 0 ? 226 : 245) : 471,
      当日领件率: index === 0 ? "95%" : "97%",
      "2400妥投率": index === 0 ? "93.8%" : "94.6%",
      "4800妥投率": index === 0 ? "95.8%" : "96.6%",
      "72H完结率": "98%",
      DSP断更率: index === 0 ? "1.2%" : "0.8%",
      虚假签收率: "0.2%",
      DSP疑似丢失数: index === 0 ? 1 : twoDrivers ? 1 : 2,
    } : kind === "monthly-drivers" ? {
      星级: index === 0 ? 4 : 5,
      得分: index === 0 ? 88 : 90,
      红线行为量: 0,
      领件量: index === 0 ? 420 : 460,
      妥投量: index === 0 ? 405 : 448,
      司机客诉量: index === 0 ? 1 : 0,
      司机断更量: 0,
    } : {}
    return { id, name, metrics: content.driverFields.map((label) => ({ label, value: values[label] ?? "—" })) }
  }) : []
  const shownMetrics = kind === "monthly-drivers" ? [
    { label: "派件司机人数", value: drivers.length },
    { label: "活跃司机人数", value: drivers.length },
    { label: "派件司机平均星级", value: drivers.length > 1 ? 4.5 : 4 },
    { label: "派件司机平均分数", value: drivers.length > 1 ? 89 : 88 },
  ] : metrics
  return {
    variables, titleEn, bodyEn,
    system: {
      appAction, metrics: shownMetrics, webPath, webGuideKind: withdrawal ? "withdrawal" : undefined,
      webActionLabel: webPath ? `打开${content.webEntry.split(" → ")[0]}` : undefined,
    },
    details: allowDriverDrill ? { drivers: driverRows } : undefined,
  }
}
