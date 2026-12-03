import type { Bill } from "../bills/model"
import { scenarioBillId, scenarioBusinessDay, scenarioConfirmedAt, scenarioEventAt, scenarioGeneratedAt, scenarioSnapshotAt, scenarioWaybillNo } from "../bills/demo-claim-scenario"

export const DEMO_DSP_ORG_ID = "org-1"
export const CLAIM_WINDOW_MS = 168 * 60 * 60 * 1000
export const SUPPLEMENT_WINDOW_MS = 48 * 60 * 60 * 1000

// Mock EPSS financial claim-type catalog. The production list is supplied by EPSS.
export const MOCK_EPSS_FINANCIAL_CLAIM_TYPES = [
  "司机偷盗", "虚假签收", "司机损坏客户财务", "司机骚扰客户", "司机与客户发生冲突", "破损",
] as const

export function claimBusinessKey(billId: string, waybillNo: string, claimType: string) {
  return JSON.stringify([billId, waybillNo, claimType])
}

export type AppealStatus = "pending" | "supplement_required" | "reviewing" | "approved" | "rejected"
export const APPEAL_STATUS_LABELS: Record<AppealStatus, string> = {
  pending: "待审核", supplement_required: "待补充材料", reviewing: "审核中", approved: "已通过", rejected: "不通过",
}
export type ReversalStatus = "pending_reversal" | "reversed" | "not_required"
export const REVERSAL_STATUS_LABELS: Record<ReversalStatus, string> = {
  pending_reversal: "待红冲", reversed: "已红冲", not_required: "无需红冲",
}
export type AppealAttachment = { id: string; name?: string; size: number; type: string; previewUrl?: string }
export type AppealEvent = { id: string; title: string; time: string; actor: string; note?: string; noteLabel?: string; materials?: AppealAttachment[]; reasonType?: string }
export type Appeal = {
  id: string; billId: string; dspOrgId: string; waybillNo: string; claimType: string; claimCents: number
  billCreatedAt: string; submittedAt: string; submittedBy: string; source: "DSP管理平台" | "FMS"
  billConfirmedAt?: string; billConfirmationStatus: Bill["status"]; fleet: string; courier: string; courierId: string; handler?: string
  reason: string; materials: AppealAttachment[]; status: AppealStatus
  supplementReason?: string; supplementDescription?: string; supplementDescriptionAttachments?: AppealAttachment[]
  supplementRequestedAt?: string; supplementDueAt?: string
  supplementRemainingSeconds?: number
  supplementNote?: string; supplementMaterials?: AppealAttachment[]; supplementedAt?: string
  resultReasonType?: string; resultNote?: string; reviewedBy?: string; reviewedAt?: string
  reversalStatus: ReversalStatus; reversalBillId?: string
  events: AppealEvent[]
}
export type AppealState = { appeals: Appeal[] }
export type AppealListFilters = { from: string; to: string; waybillNo: string; billId: string; claimType: string; status: AppealStatus | "all"; reversalStatus: ReversalStatus | "all" }

// Prototype EPSS read interfaces. The UI consumes their responses as list and detail data.
export function queryMockEpssAppealList(state: AppealState, dspOrgId: string, filters: AppealListFilters, timeZone: string) {
  const scoped = state.appeals.filter((appeal) => appeal.dspOrgId === dspOrgId)
  const createdOn = (value: string) => {
    const parts = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone }).formatToParts(new Date(value))
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]))
    return `${values.year}-${values.month}-${values.day}`
  }
  const rows = scoped.filter((appeal) => {
    const created = createdOn(appeal.submittedAt)
    return (!filters.from || created >= filters.from) && (!filters.to || created <= filters.to)
      && (!filters.waybillNo || appeal.waybillNo.includes(filters.waybillNo))
      && (!filters.billId || appeal.billId.includes(filters.billId))
      && (filters.claimType === "all" || appeal.claimType === filters.claimType)
      && (filters.status === "all" || appeal.status === filters.status)
      && (filters.reversalStatus === "all" || appeal.reversalStatus === filters.reversalStatus)
  }).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))
  return {
    rows,
    total: rows.length,
    claimTypes: [...MOCK_EPSS_FINANCIAL_CLAIM_TYPES],
    quickCounts: {
      supplement_required: scoped.filter((appeal) => appeal.status === "supplement_required").length,
      pending: scoped.filter((appeal) => appeal.status === "pending").length,
      reviewing: scoped.filter((appeal) => appeal.status === "reviewing").length,
      pending_reversal: scoped.filter((appeal) => appeal.reversalStatus === "pending_reversal").length,
    },
  }
}

export function getMockEpssAppealDetail(state: AppealState, dspOrgId: string, appealId: string | undefined) {
  return state.appeals.find((appeal) => appeal.id === appealId && appeal.dspOrgId === dspOrgId)
}

export function canSupplementAppeal(appeal: Appeal) {
  return appeal.status === "supplement_required" && !appeal.supplementedAt && (appeal.supplementRemainingSeconds ?? 0) > 0
}
export function formatSupplementRemaining(seconds: number | undefined) {
  if (seconds === undefined || !Number.isFinite(seconds)) return null
  const duration = seconds < 24 * 3600
    ? formatRemainingDuration(seconds)
    : `${Math.floor(seconds / 3600) + (seconds % 3600 >= 30 * 60 ? 1 : 0)}小时`
  return duration ? `剩余时长：${duration}` : null
}
export function formatRemainingDuration(seconds: number | undefined) {
  if (seconds === undefined || !Number.isFinite(seconds)) return null
  if (seconds <= 0) return "0分钟"
  if (seconds < 60) return "不足1分钟"
  if (seconds < 24 * 3600) {
    const totalMinutes = Math.floor(seconds / 60)
    const hours = Math.floor(totalMinutes / 60)
    const minutes = totalMinutes % 60
    return hours ? `${hours}小时${minutes ? `${minutes}分钟` : ""}` : `${minutes}分钟`
  }
  const roundedHours = Math.floor(seconds / 3600) + (seconds % 3600 >= 30 * 60 ? 1 : 0)
  const days = Math.floor(roundedHours / 24)
  const hours = roundedHours % 24
  return `${days}天${hours ? `${hours}小时` : ""}`
}
export type EligibilityReason = "BILL_NOT_FOUND" | "WAYBILL_NOT_FOUND" | "DSP_MISMATCH" | "BILL_NOT_CONFIRMED" | "BILL_EXPIRED" | "ALREADY_APPEALED" | "EPSS_RULE_BLOCKED"
export type AppealEligibility = { canAppeal: boolean; deadlineAt: string; remainingSeconds?: number; reasonCode?: EligibilityReason; reason?: string; appeal?: Appeal }
export type BillAppealAvailability = "eligible" | "ineligible" | "unavailable"
export type WaybillAppealAvailability = BillAppealAvailability | "appealed"

export function isAppealEligibilityUnavailable(eligibility: AppealEligibility | undefined) {
  return !eligibility || !eligibility.deadlineAt || eligibility.reasonCode === "BILL_NOT_FOUND" || eligibility.reasonCode === "WAYBILL_NOT_FOUND" || eligibility.reasonCode === "DSP_MISMATCH" || (eligibility.reasonCode === "ALREADY_APPEALED" && !eligibility.appeal)
}

export function getWaybillAppealAvailability(eligibility: AppealEligibility | undefined): WaybillAppealAvailability {
  if (eligibility?.appeal) return "appealed"
  if (isAppealEligibilityUnavailable(eligibility)) return "unavailable"
  return eligibility?.canAppeal ? "eligible" : "ineligible"
}

export function summarizeBillAppealAvailability(waybillNos: string[], eligibilityByWaybill: ReadonlyMap<string, AppealEligibility> | null): BillAppealAvailability {
  const uniqueWaybills = [...new Set(waybillNos)]
  if (!eligibilityByWaybill || !uniqueWaybills.length) return "unavailable"
  let hasEligibleWaybill = false
  for (const waybillNo of uniqueWaybills) {
    const eligibility = eligibilityByWaybill.get(waybillNo)
    if (isAppealEligibilityUnavailable(eligibility)) return "unavailable"
    if (eligibility?.canAppeal) hasEligibleWaybill = true
  }
  return hasEligibleWaybill ? "eligible" : "ineligible"
}

export function summarizeBillAppealRemainingSeconds(waybillNos: string[], eligibilityByWaybill: ReadonlyMap<string, AppealEligibility> | null): number | undefined {
  if (summarizeBillAppealAvailability(waybillNos, eligibilityByWaybill) !== "eligible") return undefined
  let shortest = Number.POSITIVE_INFINITY
  for (const waybillNo of new Set(waybillNos)) {
    const eligibility = eligibilityByWaybill?.get(waybillNo)
    if (!eligibility?.canAppeal) continue
    const seconds = eligibility.remainingSeconds
    if (seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) return undefined
    shortest = Math.min(shortest, seconds)
  }
  return Number.isFinite(shortest) ? shortest : undefined
}

const blockedWaybills = new Set(["GFUS2611250000006", scenarioWaybillNo(6)])
const fileLimits: Record<string, number> = {
  jpg: 10, jpeg: 10, png: 10, mp4: 100, mov: 100, pdf: 20, doc: 20, docx: 20, xls: 20, xlsx: 20,
}

export function appealDeadline(billCreatedAt: string) {
  return new Date(Date.parse(billCreatedAt) + CLAIM_WINDOW_MS).toISOString()
}

export function getAppealEligibility(bill: Bill | undefined, dspOrgId: string, waybillNo: string, claimType: string, validClaimRows: { id: string; type: string }[], appeals: Appeal[], now: string): AppealEligibility {
  if (!bill || bill.kind !== "delivery") return { canAppeal: false, deadlineAt: "", reasonCode: "BILL_NOT_FOUND", reason: "派费账单不存在" }
  const deadlineAt = appealDeadline(bill.createdAt)
  const remainingSeconds = Math.max(0, Math.ceil((Date.parse(deadlineAt) - Date.parse(now)) / 1000))
  if (bill.dspOrgId !== dspOrgId) return { canAppeal: false, deadlineAt, remainingSeconds, reasonCode: "DSP_MISMATCH", reason: "当前 DSP 无权查看该账单" }
  if (!validClaimRows.some((row) => row.id === waybillNo && row.type === claimType)) return { canAppeal: false, deadlineAt, remainingSeconds, reasonCode: "WAYBILL_NOT_FOUND", reason: "该派费账单的理赔明细下无此运单及理赔类型" }
  const appeal = appeals.find((item) => item.billId === bill.id && item.dspOrgId === dspOrgId && item.waybillNo === waybillNo && item.claimType === claimType)
  if (appeal) return { canAppeal: false, deadlineAt, remainingSeconds, reasonCode: "ALREADY_APPEALED", reason: "已存在理赔申诉单", appeal }
  if (bill.status !== "confirmed") return { canAppeal: false, deadlineAt, remainingSeconds, reasonCode: "BILL_NOT_CONFIRMED", reason: "账单尚未由 DSP 确认" }
  if (Date.parse(now) >= Date.parse(deadlineAt)) return { canAppeal: false, deadlineAt, remainingSeconds, reasonCode: "BILL_EXPIRED", reason: "已超过 7 天申诉期" }
  if (blockedWaybills.has(waybillNo)) return { canAppeal: false, deadlineAt, remainingSeconds, reasonCode: "EPSS_RULE_BLOCKED", reason: "该运单不符合问题件申诉规则" }
  return { canAppeal: true, deadlineAt, remainingSeconds }
}


export function validateAppealMaterials(files: { name: string; size: number }[]) {
  if (files.length < 1 || files.length > 5) throw new Error("请上传 1–5 个申诉材料")
  for (const file of files) {
    const extension = file.name.split(".").pop()?.toLowerCase() ?? ""
    const limit = fileLimits[extension]
    if (!limit) throw new Error("支持 JPG、PNG、MP4、MOV、PDF、Word 或 Excel 文件")
    if (file.size <= 0 || file.size > limit * 1024 * 1024) throw new Error(`${file.name} 为空或超过 ${limit} MB`)
  }
}

function materialRecords(files: { name: string; size: number; type: string; previewUrl?: string }[], prefix: string): AppealAttachment[] {
  return files.map((file, index) => ({ id: `${prefix}-${index}`, name: file.name, size: file.size, type: file.type, previewUrl: file.previewUrl }))
}

export function createAppeal(state: AppealState, bill: Bill, dspOrgId: string, waybillNo: string, validClaimRows: { id: string; type: string }[], claimType: string, claimCents: number, courier: string, courierId: string, reason: string, files: { name: string; size: number; type: string; previewUrl?: string }[], actor: string, now: string): { state: AppealState; appeal: Appeal } {
  const eligibility = getAppealEligibility(bill, dspOrgId, waybillNo, claimType, validClaimRows, state.appeals, now)
  if (!eligibility.canAppeal) throw new Error(eligibility.reason ?? "当前不可申诉")
  const trimmed = reason.trim()
  if (!trimmed || trimmed.length > 500) throw new Error("申诉理由须填写 1–500 字")
  validateAppealMaterials(files)
  const serial = String(state.appeals.length + 1).padStart(3, "0")
  const id = `AP${now.slice(0, 10).replaceAll("-", "")}${serial}`
  const materials = materialRecords(files, id)
  const appeal: Appeal = {
    id, billId: bill.id, dspOrgId, waybillNo, claimType, claimCents,
    billCreatedAt: bill.createdAt, submittedAt: now, submittedBy: actor, source: "DSP管理平台",
    billConfirmedAt: bill.logs.find((log) => log.action === "DSP确认账单")?.time,
    billConfirmationStatus: bill.status, fleet: bill.fleet, courier, courierId, handler: "待分配",
    reason: trimmed, materials, status: "pending", reversalStatus: "not_required",
    events: [{ id: `${id}-submit`, title: "提交申诉", time: now, actor, note: trimmed, noteLabel: "申诉理由", materials }],
  }
  return { state: { appeals: [appeal, ...state.appeals] }, appeal }
}

export function supplementAppeal(state: AppealState, appealId: string, dspOrgId: string, note: string, files: { name: string; size: number; type: string; previewUrl?: string }[], actor: string, now: string): AppealState {
  const appeal = state.appeals.find((item) => item.id === appealId && item.dspOrgId === dspOrgId)
  if (!appeal) throw new Error("申诉单不存在或无权操作")
  if (appeal.status !== "supplement_required" || !appeal.supplementDueAt || appeal.supplementedAt) throw new Error("当前状态不可补充材料")
  if (Date.parse(now) >= Date.parse(appeal.supplementDueAt)) throw new Error("已超过 48 小时补件期限")
  if (note.trim().length > 500) throw new Error("补充说明最多 500 字")
  validateAppealMaterials(files)
  const supplementMaterials = materialRecords(files, `${appealId}-supplement`)
  return { appeals: state.appeals.map((item) => item.id === appealId ? {
    ...item, status: "reviewing" as const, reversalStatus: "not_required" as const, reversalBillId: undefined, supplementRemainingSeconds: undefined, supplementNote: note.trim(), supplementMaterials, supplementedAt: now,
    reason: note.trim() || item.reason, materials: supplementMaterials,
    events: [{ id: `${appealId}-supplement`, title: "已补充材料", time: now, actor, note: note.trim() || undefined, noteLabel: "补充说明", materials: supplementMaterials }, ...item.events],
  } : item) }
}

export function expireSupplementRequests(state: AppealState, now: string): AppealState {
  let changed = false
  const appeals = state.appeals.map((appeal) => {
    if (appeal.status !== "supplement_required" || !appeal.supplementDueAt || Date.parse(now) < Date.parse(appeal.supplementDueAt)) return appeal
    changed = true
    return {
      ...appeal,
      status: "rejected" as const,
      reversalStatus: "not_required" as const,
      reversalBillId: undefined,
      supplementRemainingSeconds: undefined,
      resultReasonType: "超时未补件",
      resultNote: "补件期限已过，申诉按不通过结束。",
      reviewedBy: "系统",
      reviewedAt: appeal.supplementDueAt,
      events: [{ id: `${appeal.id}-timeout`, title: "申诉不通过", time: appeal.supplementDueAt, actor: "系统", note: "48 小时内未补充材料。", noteLabel: "审核意见", reasonType: "超时未补件" }, ...appeal.events],
    }
  })
  return changed ? { appeals } : state
}

// Prototype EPSS adapter: the server fixture owns the duration and refreshes it before UI reads it.
export function refreshMockEpssAppeals(state: AppealState, now: string): AppealState {
  const expired = expireSupplementRequests(state, now)
  const nowMs = Date.parse(now)
  let changed = expired !== state
  const appeals = expired.appeals.map((appeal) => {
    if (appeal.status !== "supplement_required" || !appeal.supplementDueAt) return appeal
    const remaining = Math.max(0, Math.ceil((Date.parse(appeal.supplementDueAt) - nowMs) / 1000))
    if (appeal.supplementRemainingSeconds === remaining) return appeal
    changed = true
    return { ...appeal, supplementRemainingSeconds: remaining }
  })
  return changed ? { appeals } : state
}

const proof = (id: string, name: string): AppealAttachment => ({
  id, size: name.endsWith(".mp4") ? 1_128_375 : 920_000,
  type: name.endsWith(".pdf") ? "application/pdf" : name.endsWith(".mp4") ? "video/mp4" : "image/png",
  previewUrl: name.endsWith(".pdf") ? "/assets/claim-appeals/document-sample.pdf" : name.endsWith(".mp4") ? "/assets/claim-appeals/video-sample.mp4" : "/assets/live-dashboard/pod/parcel-side.png",
})
const currentBill = "AP2611250001"
const currentWaybill = (index: number) => `GFUS261125${String(index).padStart(7, "0")}`
const shared = { billId: currentBill, dspOrgId: DEMO_DSP_ORG_ID, billCreatedAt: "2026-11-25T16:00:00Z", billConfirmedAt: "2026-11-25T18:00:00Z", billConfirmationStatus: "confirmed" as const, fleet: "BNA-PNS", claimType: "破损", claimCents: -29334, submittedBy: "John Smith", source: "DSP管理平台" as const, reason: "站点留存的交接照片显示包裹入站时外箱已破损，申请复核责任归属。" }
const seededAppeals: Appeal[] = [
  {
    ...shared, id: "AP20261126001", waybillNo: currentWaybill(2), claimType: "虚假签收", claimCents: -14667, courier: "Karen Polito", courierId: "254319", handler: "Lily（质控）", submittedAt: "2026-11-26T09:00:00Z", materials: [proof("p1", "交接照片.jpg")], status: "pending", reversalStatus: "not_required",
    events: [{ id: "e1", title: "提交申诉", time: "2026-11-26T09:00:00Z", actor: "John Smith", note: shared.reason, noteLabel: "申诉理由", materials: [proof("p1", "交接照片.jpg")] }],
  },
  {
    ...shared, id: "AP20261128001", waybillNo: currentWaybill(1), courier: "Edgar Chiquito", courierId: "20406", handler: "Lily（质控）", submittedAt: "2026-11-26T08:00:00Z", status: "reviewing", reversalStatus: "not_required",
    reason: "补交交接照片，申请继续审核。", materials: [proof("review-supplement", "交接照片.jpg")],
    supplementReason: "交接证据不完整", supplementRequestedAt: "2026-11-27T08:00:00Z", supplementDueAt: "2026-11-29T08:00:00Z", supplementedAt: "2026-11-28T08:00:00Z",
    supplementNote: "补交交接照片，申请继续审核。", supplementMaterials: [proof("review-supplement", "交接照片.jpg")],
    events: [
      { id: "review-supplement", title: "已补充材料", time: "2026-11-28T08:00:00Z", actor: "John Smith", note: "补交交接照片，申请继续审核。", noteLabel: "补充说明", materials: [proof("review-supplement", "交接照片.jpg")] },
      { id: "review-request", title: "请补充材料", time: "2026-11-27T08:00:00Z", actor: "Lily（质控）", reasonType: "交接证据不完整" },
      { id: "review-submit", title: "提交申诉", time: "2026-11-26T08:00:00Z", actor: "John Smith", note: shared.reason, noteLabel: "申诉理由", materials: [proof("review-submit", "POD底单.pdf")] },
    ],
  },
  {
    ...shared, id: "AP20261126002", waybillNo: currentWaybill(3), courier: "Edgar Chiquito", courierId: "20406", handler: "Lily（质控）", claimCents: -29333, submittedAt: "2026-11-25T20:00:00Z", materials: [proof("p2", "POD底单.pdf"), proof("p2-image", "交接照片.jpg"), proof("p2-video", "现场视频.mp4")], status: "supplement_required", reversalStatus: "not_required",
    supplementReason: "申诉材料不完整", supplementDescription: "请补充可辨认运单号与交接时间的站点监控截图。", supplementDescriptionAttachments: [proof("supplement-request-1", "补件说明附件.jpg")], supplementRequestedAt: "2026-11-30T00:00:00Z", supplementDueAt: "2026-12-02T00:00:00Z",
    supplementRemainingSeconds: 54000,
    events: [
      { id: "e3", title: "请补充材料", time: "2026-11-30T00:00:00Z", actor: "Lily（质控）", note: "请补充可辨认运单号与交接时间的站点监控截图。", noteLabel: "要求补件说明", reasonType: "申诉材料不完整", materials: [proof("supplement-request-1", "补件说明附件.jpg")] },
      { id: "e2", title: "提交申诉", time: "2026-11-25T20:00:00Z", actor: "John Smith", note: shared.reason, noteLabel: "申诉理由", materials: [proof("p2", "POD底单.pdf"), proof("p2-image", "交接照片.jpg"), proof("p2-video", "现场视频.mp4")] },
    ],
  },
  {
    ...shared, id: "AP20261129001", billId: "AP2611270002", billCreatedAt: "2026-11-27T16:00:00Z", billConfirmedAt: "2026-11-27T18:00:00Z",
    waybillNo: "GFUS2611270000001", claimType: "虚假签收", courier: "Edgar Chiquito", courierId: "20406", handler: "Kevin（判责组）", claimCents: -18000,
    submittedAt: "2026-11-29T15:00:00Z", reason: "签收记录与收件人反馈不一致，申请核查签收凭证。", materials: [proof("p8-submit", "签收凭证.jpg")], status: "supplement_required", reversalStatus: "not_required",
    supplementReason: "签收凭证不完整", supplementRequestedAt: "2026-12-01T03:00:00Z", supplementDueAt: "2026-12-03T03:00:00Z",
    supplementRemainingSeconds: 151200,
    events: [
      { id: "p8-request", title: "请补充材料", time: "2026-12-01T03:00:00Z", actor: "Kevin（判责组）", reasonType: "签收凭证不完整" },
      { id: "p8-submit", title: "提交申诉", time: "2026-11-29T15:00:00Z", actor: "John Smith", note: "签收记录与收件人反馈不一致，申请核查签收凭证。", noteLabel: "申诉理由", materials: [proof("p8-submit", "签收凭证.jpg")] },
    ],
  },
  {
    ...shared, id: "AP20261126003", waybillNo: currentWaybill(4), claimType: "虚假签收", courier: "Karen Polito", courierId: "254319", handler: "Kevin（判责组）", claimCents: -29333, submittedAt: "2026-11-25T18:30:00Z", materials: [proof("p3", "交接记录.jpg")], status: "approved",
    reviewedAt: "2026-11-26T07:30:00Z", reviewedBy: "Kevin（判责组）", resultReasonType: "证据充分、申诉成立", resultNote: "站点交接记录与监控一致，原责任判定有误。", reversalStatus: "pending_reversal",
    events: [
      { id: "e5", title: "申诉通过", time: "2026-11-26T07:30:00Z", actor: "Kevin（判责组）", note: "站点交接记录与监控一致，原责任判定有误。", noteLabel: "审核意见", reasonType: "证据充分、申诉成立" },
      { id: "e4", title: "提交申诉", time: "2026-11-25T18:30:00Z", actor: "John Smith", note: shared.reason, noteLabel: "申诉理由", materials: [proof("p3", "交接记录.jpg")] },
    ],
  },
  {
    ...shared, id: "AP20261126004", waybillNo: currentWaybill(5), courier: "Edgar Chiquito", courierId: "20406", handler: "Zoe（质控）", claimCents: -29333, submittedAt: "2026-11-25T19:20:00Z", materials: [proof("p4", "申诉说明.pdf")], status: "rejected", reversalStatus: "not_required",
    reviewedAt: "2026-11-26T08:40:00Z", reviewedBy: "Zoe（质控）", resultReasonType: "证据不足", resultNote: "提交材料无法证明破损发生在站点接收之前，维持原判。",
    events: [
      { id: "e7", title: "申诉不通过", time: "2026-11-26T08:40:00Z", actor: "Zoe（质控）", note: "提交材料无法证明破损发生在站点接收之前，维持原判。", noteLabel: "审核意见", reasonType: "证据不足" },
      { id: "e6", title: "提交申诉", time: "2026-11-25T19:20:00Z", actor: "John Smith", note: shared.reason, noteLabel: "申诉理由", materials: [proof("p4", "申诉说明.pdf")] },
    ],
  },
  {
    ...shared, id: "AP20260805001", billId: "AP2608030339", billCreatedAt: "2026-08-03T13:12:04Z", billConfirmedAt: "2026-08-03T17:00:00Z",
    waybillNo: "GFUS2608030000001", courier: "Edgar Chiquito", courierId: "20406", handler: "Kevin（判责组）", claimCents: -13052,
    submittedAt: "2026-08-05T12:00:00Z", reason: "补充站点交接监控，画面可辨认运单号和交接时间。", materials: [proof("p6-supplement", "站点监控截图.jpg")], status: "approved", reversalStatus: "pending_reversal",
    supplementReason: "交接证据不完整", supplementDescription: "请补充交接现场监控截图。", supplementDescriptionAttachments: [proof("p6-request", "补件示例.jpg")],
    supplementRequestedAt: "2026-08-06T10:00:00Z", supplementDueAt: "2026-08-08T10:00:00Z", supplementedAt: "2026-08-07T08:00:00Z",
    supplementNote: "补充站点交接监控，画面可辨认运单号和交接时间。", supplementMaterials: [proof("p6-supplement", "站点监控截图.jpg")],
    reviewedAt: "2026-08-08T15:00:00Z", reviewedBy: "Kevin（判责组）", resultReasonType: "补件证据充分", resultNote: "补充监控与交接记录一致，申诉成立。",
    events: [
      { id: "p6-review", title: "申诉通过", time: "2026-08-08T15:00:00Z", actor: "Kevin（判责组）", note: "补充监控与交接记录一致，申诉成立。", noteLabel: "审核意见", reasonType: "补件证据充分" },
      { id: "p6-supplement", title: "已补充材料", time: "2026-08-07T08:00:00Z", actor: "John Smith", note: "补充站点交接监控，画面可辨认运单号和交接时间。", noteLabel: "补充说明", materials: [proof("p6-supplement", "站点监控截图.jpg")] },
      { id: "p6-request", title: "请补充材料", time: "2026-08-06T10:00:00Z", actor: "Kevin（判责组）", note: "请补充交接现场监控截图。", noteLabel: "要求补件说明", reasonType: "交接证据不完整", materials: [proof("p6-request", "补件示例.jpg")] },
      { id: "p6-submit", title: "提交申诉", time: "2026-08-05T12:00:00Z", actor: "John Smith", note: "包裹破损责任归属有异议，请复核站点交接记录。", noteLabel: "申诉理由", materials: [proof("p6-submit", "交接记录.jpg")] },
    ],
  },
  {
    ...shared, id: "AP20260729001", billId: "AP2607270306", billCreatedAt: "2026-07-27T13:12:04Z", billConfirmedAt: "2026-07-27T17:00:00Z",
    waybillNo: "GFUS2607270000001", courier: "Edgar Chiquito", courierId: "20406", handler: "Zoe（质控）", claimCents: -13334,
    submittedAt: "2026-07-29T11:00:00Z", reason: "补交外箱照片，申请再次核对破损发生环节。", materials: [proof("p7-supplement", "外箱照片.jpg")], status: "rejected", reversalStatus: "not_required",
    supplementReason: "无法确认破损时间", supplementRequestedAt: "2026-07-30T09:00:00Z", supplementDueAt: "2026-08-01T09:00:00Z", supplementedAt: "2026-07-31T07:00:00Z",
    supplementNote: "补交外箱照片，申请再次核对破损发生环节。", supplementMaterials: [proof("p7-supplement", "外箱照片.jpg")],
    reviewedAt: "2026-08-01T12:00:00Z", reviewedBy: "Zoe（质控）", resultReasonType: "补件后证据仍不足", resultNote: "补充照片未显示交接时间，不能证明破损发生在站点接收前，维持原判。",
    events: [
      { id: "p7-review", title: "申诉不通过", time: "2026-08-01T12:00:00Z", actor: "Zoe（质控）", note: "补充照片未显示交接时间，不能证明破损发生在站点接收前，维持原判。", noteLabel: "审核意见", reasonType: "补件后证据仍不足" },
      { id: "p7-supplement", title: "已补充材料", time: "2026-07-31T07:00:00Z", actor: "John Smith", note: "补交外箱照片，申请再次核对破损发生环节。", noteLabel: "补充说明", materials: [proof("p7-supplement", "外箱照片.jpg")] },
      { id: "p7-request", title: "请补充材料", time: "2026-07-30T09:00:00Z", actor: "Zoe（质控）", reasonType: "无法确认破损时间" },
      { id: "p7-submit", title: "提交申诉", time: "2026-07-29T11:00:00Z", actor: "John Smith", note: "认为理赔金额与实际破损程度不符，请核对。", noteLabel: "申诉理由", materials: [proof("p7-submit", "签收照片.jpg")] },
    ],
  },
  {
    ...shared, id: "AP20260815001", billId: "AP2608100610", billCreatedAt: "2026-08-10T13:12:04Z", billConfirmedAt: "2026-08-10T17:00:00Z", waybillNo: currentWaybill(4), claimType: "破损", courier: "Edgar Chiquito", courierId: "20406", handler: "Lily（质控）", claimCents: -20500,
    submittedAt: "2026-08-12T16:00:00Z", materials: [proof("p5", "历史轨迹.jpg")], status: "approved", source: "FMS",
    reviewedAt: "2026-08-15T15:00:00Z", reviewedBy: "Lily（质控）", resultReasonType: "系统误判", resultNote: "原丢失判定已撤销。", reversalStatus: "reversed", reversalBillId: "RC2608150001",
    events: [
      { id: "e9", title: "申诉通过", time: "2026-08-15T15:00:00Z", actor: "Lily（质控）", note: "原丢失判定已撤销。", noteLabel: "审核意见", reasonType: "系统误判" },
      { id: "e8", title: "提交申诉", time: "2026-08-12T16:00:00Z", actor: "John Smith", note: shared.reason, noteLabel: "申诉理由", materials: [proof("p5", "历史轨迹.jpg")] },
    ],
  },
]
const scenarioAppealId = (index: number) => `AP${scenarioBusinessDay.replaceAll("-", "")}${900 + index}`
const scenarioShared = {
  billId: scenarioBillId, dspOrgId: DEMO_DSP_ORG_ID, billCreatedAt: scenarioGeneratedAt,
  billConfirmedAt: scenarioConfirmedAt, billConfirmationStatus: "confirmed" as const,
  fleet: "BNA-PNS", submittedBy: "John Smith", source: "DSP管理平台" as const,
  reason: "站点交接记录与理赔判责不一致，申请复核。",
}
const scenarioSubmitMaterial = proof("scenario-submit", "交接照片.jpg")
const scenarioSupplementMaterial = proof("scenario-supplement", "补充凭证.pdf")
const scenarioRequestAt = scenarioEventAt(0.8)
const scenarioDueAt = new Date(Date.parse(scenarioRequestAt) + SUPPLEMENT_WINDOW_MS).toISOString()
const scenarioAppeals: Appeal[] = [
  {
    ...scenarioShared, id: scenarioAppealId(1), waybillNo: scenarioWaybillNo(1), claimType: "破损", claimCents: -30000,
    courier: "Edgar Chiquito", courierId: "20406", handler: "待分配", submittedAt: scenarioEventAt(0.2),
    materials: [scenarioSubmitMaterial], status: "pending", reversalStatus: "not_required",
    events: [{ id: "scenario-pending-submit", title: "提交申诉", time: scenarioEventAt(0.2), actor: "John Smith", note: scenarioShared.reason, noteLabel: "申诉理由", materials: [scenarioSubmitMaterial] }],
  },
  {
    ...scenarioShared, id: scenarioAppealId(2), waybillNo: scenarioWaybillNo(2), claimType: "虚假签收", claimCents: -15000,
    courier: "Karen Polito", courierId: "254319", handler: "Lily（质控）", submittedAt: scenarioEventAt(0.1),
    materials: [scenarioSupplementMaterial], status: "reviewing", reversalStatus: "not_required",
    supplementReason: "交接证据不完整", supplementRequestedAt: scenarioEventAt(0.35),
    supplementDueAt: new Date(Date.parse(scenarioEventAt(0.35)) + SUPPLEMENT_WINDOW_MS).toISOString(),
    supplementedAt: scenarioEventAt(0.55), supplementNote: "补充了签收凭证。", supplementMaterials: [scenarioSupplementMaterial],
    events: [
      { id: "scenario-reviewing-supplement", title: "已补充材料", time: scenarioEventAt(0.55), actor: "John Smith", note: "补充了签收凭证。", noteLabel: "补充说明", materials: [scenarioSupplementMaterial] },
      { id: "scenario-reviewing-request", title: "请补充材料", time: scenarioEventAt(0.35), actor: "Lily（质控）", reasonType: "交接证据不完整" },
      { id: "scenario-reviewing-submit", title: "提交申诉", time: scenarioEventAt(0.1), actor: "John Smith", note: scenarioShared.reason, noteLabel: "申诉理由", materials: [scenarioSubmitMaterial] },
    ],
  },
  {
    ...scenarioShared, id: scenarioAppealId(3), waybillNo: scenarioWaybillNo(3), claimType: "破损", claimCents: -30000,
    courier: "Edgar Chiquito", courierId: "20406", handler: "Lily（质控）", submittedAt: scenarioEventAt(0.3),
    materials: [scenarioSubmitMaterial], status: "supplement_required", reversalStatus: "not_required",
    supplementReason: "申诉材料不完整", supplementDescription: "请补充可辨认运单号的交接照片。",
    supplementRequestedAt: scenarioRequestAt, supplementDueAt: scenarioDueAt,
    supplementRemainingSeconds: Math.ceil((Date.parse(scenarioDueAt) - Date.parse(scenarioSnapshotAt)) / 1000),
    events: [
      { id: "scenario-required-request", title: "请补充材料", time: scenarioRequestAt, actor: "Lily（质控）", note: "请补充可辨认运单号的交接照片。", noteLabel: "要求补件说明", reasonType: "申诉材料不完整" },
      { id: "scenario-required-submit", title: "提交申诉", time: scenarioEventAt(0.3), actor: "John Smith", note: scenarioShared.reason, noteLabel: "申诉理由", materials: [scenarioSubmitMaterial] },
    ],
  },
  {
    ...scenarioShared, id: scenarioAppealId(4), waybillNo: scenarioWaybillNo(4), claimType: "虚假签收", claimCents: -30000,
    courier: "Karen Polito", courierId: "254319", handler: "Kevin（判责组）", submittedAt: scenarioEventAt(0.25),
    materials: [scenarioSubmitMaterial], status: "approved", reversalStatus: "pending_reversal",
    reviewedAt: scenarioEventAt(0.7), reviewedBy: "Kevin（判责组）", resultReasonType: "证据充分、申诉成立", resultNote: "交接记录与站点监控一致。",
    events: [
      { id: "scenario-approved-review", title: "申诉通过", time: scenarioEventAt(0.7), actor: "Kevin（判责组）", note: "交接记录与站点监控一致。", noteLabel: "审核意见", reasonType: "证据充分、申诉成立" },
      { id: "scenario-approved-submit", title: "提交申诉", time: scenarioEventAt(0.25), actor: "John Smith", note: scenarioShared.reason, noteLabel: "申诉理由", materials: [scenarioSubmitMaterial] },
    ],
  },
  {
    ...scenarioShared, id: scenarioAppealId(5), waybillNo: scenarioWaybillNo(5), claimType: "破损", claimCents: -30000,
    courier: "Edgar Chiquito", courierId: "20406", handler: "Zoe（质控）", submittedAt: scenarioEventAt(0.3),
    materials: [scenarioSubmitMaterial], status: "rejected", reversalStatus: "not_required",
    reviewedAt: scenarioEventAt(0.75), reviewedBy: "Zoe（质控）", resultReasonType: "证据不足", resultNote: "现有照片不足以推翻原判责。",
    events: [
      { id: "scenario-rejected-review", title: "申诉不通过", time: scenarioEventAt(0.75), actor: "Zoe（质控）", note: "现有照片不足以推翻原判责。", noteLabel: "审核意见", reasonType: "证据不足" },
      { id: "scenario-rejected-submit", title: "提交申诉", time: scenarioEventAt(0.3), actor: "John Smith", note: scenarioShared.reason, noteLabel: "申诉理由", materials: [scenarioSubmitMaterial] },
    ],
  },
]
export const historicalAppealState: AppealState = { appeals: seededAppeals }
export const initialAppealState: AppealState = { appeals: [...scenarioAppeals, ...historicalAppealState.appeals] }
