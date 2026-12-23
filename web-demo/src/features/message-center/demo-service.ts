import { AsyncLocalStorage } from "node:async_hooks"
import { runWithSnapshot } from "./demo-database"
import { messageCutoff, messageWindow } from "./message-window"
import { feedbackSamples } from "./feedback-samples"
import { feedbackCutoff, type FeedbackQuery } from "./feedback"
import { randomUUID } from "node:crypto"
import { mockSession } from "@/mocks/session"
import { roleCatalog } from "@/features/system-management/role-policy-data"
import { initialStaffRows } from "@/features/team/staff/mock-data"
import { announcementFormat, SUBJECT_AVATAR_MAX_BYTES, SUBJECT_AVATAR_TYPES, systemDemoKinds } from "./demo-types"
import { DEFAULT_MANUAL_SUBJECT_ID, canonicalSubjectId, defaultSubjectAvatar, initialMessageSubjects, normalizeSystemTemplate, upstreamRules, systemCopyWithRanges, systemRecipientRoleLabel } from "./system-message-catalog"
import { systemDemoEvent } from "./system-demo-events"
import { inboxPreviewEvent, legacyPreviewBodyRanges } from "./inbox-preview-events"
import { announcementLanguageLabels, firstIncompleteAnnouncementLanguage } from "./announcement-content"
import { manualAnnouncementSamples, manualSampleContent } from "./manual-announcement-samples"
import type {
  AnnouncementDraft,
  AnnouncementAudience,
  AnnouncementContent,
  AnnouncementHistoryEntry,
  AnnouncementTargetScope,
  AnnouncedMessage,
  AssessmentDetails,
  DemoCatalog,
  DemoDriver,
  DemoInboxScope,
  DemoMessage,
  FeedbackEntry,
  ManualMessageRow,
  MessagePublishResult,
  ManagedMessageSubject,
  MessageSubject,
  MessageSubjectIdentity,
  SystemCopyField,
  SystemVariableRange,
  SystemMessageContent,
  SystemMessageKind,
  SystemDemoKind,
  SystemMessageDetails,
  SystemMessageRule,
  SystemMessageTemplate,
} from "./demo-types"

const fleets = mockSession.organizations.map(({ id, name }) => ({ id, name }))
const managerId = mockSession.user.id
const manualStaff = [
  ...initialStaffRows,
  ...fleets.map(({ id }) => ({
    organizationId: id, userId: managerId, roleIds: ["role-owner", "role-manager"], employmentStatus: "active",
  })),
]
const drivers: DemoDriver[] = [
  { id: "driver-a", organizationId: "org-1", name: "Alex Rivera", route: "JAM-12" },
  { id: "driver-b", organizationId: "org-1", name: "Jordan Lee", route: "JAM-14" },
  { id: "driver-c", organizationId: "org-2", name: "Taylor Morgan", route: "JAM-21" },
]

function rate(signed: number, assigned: number) {
  return Math.round((signed / assigned) * 1000) / 10
}

function buildAssessment(
  organizationId: string,
  week: string,
  start: string,
  end: string,
  version: string,
  counts: Array<[signed: number, assigned: number]>,
): AssessmentDetails {
  const rows = drivers.filter((driver) => driver.organizationId === organizationId).map((driver, index) => {
    const [signed, assigned] = counts[index]
    return { ...driver, signed, assigned, rate: rate(signed, assigned) }
  })
  const signed = rows.reduce((total, row) => total + row.signed, 0)
  const assigned = rows.reduce((total, row) => total + row.assigned, 0)
  return {
    summary: {
      id: `${organizationId}-${week}-${version}`,
      organizationId,
      week,
      start,
      end,
      version,
      metric: "2400 妥投率",
      signed,
      assigned,
      rate: rate(signed, assigned),
      target: 96,
    },
    rows,
  }
}

const assessments = [
  buildAssessment("org-1", "2026-W49", "2026-11-30", "2026-12-06", "v1", [[180, 200], [290, 300]]),
  buildAssessment("org-1", "2026-W49", "2026-11-30", "2026-12-06", "v2", [[180, 200], [285, 300]]),
  buildAssessment("org-2", "2026-W49", "2026-11-30", "2026-12-06", "v1", [[184, 200]]),
]

const registeredRules = new Map(upstreamRules().map((rule) => [rule.kind, rule]))
const SCENARIO_SAMPLE_VERSION = 4
const systemCopyFields = ["title", "body", "titleEn", "bodyEn"] as const

function systemMessageCopy(rule: SystemMessageRule, event: { variables: Record<string, string> }) {
  const render = (template: SystemMessageTemplate) => ({
    title: systemCopyWithRanges(template.title, event.variables),
    body: systemCopyWithRanges(template.body, event.variables),
  })
  const zh = render(rule.translations.zh)
  const en = render(rule.translations.en)
  const es = render(rule.translations.es)
  return {
    title: zh.title.text, body: zh.body.text, titleEn: en.title.text, bodyEn: en.body.text,
    translations: {
      zh: { title: zh.title.text, body: zh.body.text },
      en: { title: en.title.text, body: en.body.text },
      es: { title: es.title.text, body: es.body.text },
    },
    variableRanges: { title: zh.title.ranges, body: zh.body.ranges, titleEn: en.title.ranges, bodyEn: en.body.ranges, titleEs: es.title.ranges, bodyEs: es.body.ranges },
  }
}

interface PublicationRecipient {
  accountId: string
  readAt: string | null
  phoneRemindedAt?: string
  reminderSuppressed?: true
  organizationIds?: string[]
}

interface ManualRelease {
  targetScope?: AnnouncementTargetScope
  organizationIds: string[]
  roles: AnnouncedMessage["roles"]
  delayDuringRest: boolean
  revision: number
  history: AnnouncementHistoryEntry[]
  withdrawn?: boolean
}

interface Publication {
  message: DemoMessage
  recipients: PublicationRecipient[]
  manual?: ManualRelease
  sampleVersion?: number
  demoContentVersion?: number
  phoneReminderAt?: string
  cancelled?: true
  businessDetails?: SystemMessageDetails
}

interface FeedbackExportLog {
  actorId: string
  createdAt: string
  userId?: string
  timeZone: string
  query: FeedbackQuery
  count: number
}

interface DemoState {
  mutedSubjects?: Map<string, Set<string>>
  publications: Publication[]
  feedback: FeedbackEntry[]
  feedbackExports?: FeedbackExportLog[]
  subjects?: MessageSubject[]
  rules?: Partial<Record<SystemMessageKind, SystemMessageRule>>
  announcements?: AnnouncementDraft[]
  deletedManualSampleIds?: Set<string>
}

const processState = globalThis as typeof globalThis & { dspMessageDemoState?: DemoState }
const state = processState.dspMessageDemoState ??= { publications: [], feedback: [] }

const requestState = new AsyncLocalStorage<DemoState>()
function currentState() {
  return requestState.getStore() ?? state
}

type StoredState = Omit<DemoState, "mutedSubjects" | "deletedManualSampleIds"> & {
  mutedSubjects?: [string, string[]][]
  deletedManualSampleIds?: string[]
}

function encode(data: DemoState) {
  return JSON.stringify({
    ...data,
    mutedSubjects: data.mutedSubjects && Array.from(data.mutedSubjects, ([id, subjects]) => [id, [...subjects]]),
    deletedManualSampleIds: data.deletedManualSampleIds && [...data.deletedManualSampleIds],
  } satisfies StoredState)
}

export async function withMessageStore<T>(operation: () => T | Promise<T>): Promise<T> {
  const url = process.env.DSP_MESSAGE_DATABASE_URL
  if (!url) {
    if (process.env.NODE_ENV === "production") throw new MessageDemoError("消息中心尚未配置共享数据库。", 503)
    return operation()
  }
  try {
    return await runWithSnapshot(url, () => encode(state), async snapshot => {
      const stored: StoredState = JSON.parse(snapshot)
      const data: DemoState = {
        ...stored,
        mutedSubjects: stored.mutedSubjects && new Map(stored.mutedSubjects.map(([id, subjects]) => [id, new Set(subjects)])),
        deletedManualSampleIds: stored.deletedManualSampleIds && new Set(stored.deletedManualSampleIds),
      }
      const result = await requestState.run(data, operation)
      return { result, snapshot: encode(data) }
    })
  } catch (error) {
    if (error instanceof MessageDemoError) throw error
    console.error("DSP message operation failed", error instanceof Error ? error.name : "unknown")
    throw new MessageDemoError("消息中心暂时不可用，请稍后重试。", 503)
  }
}

// The preview can retain the previous catalog in memory after a code reload.
for (const [index, subject] of (state.subjects ?? []).entries()) {
  subject.id = canonicalSubjectId(subject.id)
  delete (subject as MessageSubject & { usage?: string }).usage
  if (!Number.isInteger(subject.sortOrder) || subject.sortOrder < 1) subject.sortOrder = index + 1
}
if (state.subjects) {
  if (!state.subjects.some(({ id }) => id === DEFAULT_MANUAL_SUBJECT_ID)) {
    state.subjects.push({
      ...initialMessageSubjects.find(({ id }) => id === DEFAULT_MANUAL_SUBJECT_ID)!,
      sortOrder: Math.max(0, ...state.subjects.map(({ sortOrder }) => sortOrder)) + 1,
    })
  }
}
for (const rule of Object.values(state.rules ?? {})) {
  if (rule?.subjectId) rule.subjectId = canonicalSubjectId(rule.subjectId)
}
for (const { message } of state.publications) {
  const sender = message.system?.subject
  if (sender) sender.id = canonicalSubjectId(sender.id)
}

export class MessageDemoError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message)
  }
}

function requireFleet(id: string) {
  const fleet = fleets.find((item) => item.id === id)
  if (!fleet) throw new MessageDemoError("找不到该车队。", 404)
  return fleet
}

function requireDriver(id: string) {
  const driver = drivers.find((item) => item.id === id)
  if (!driver) throw new MessageDemoError("找不到该演示司机。", 404)
  return driver
}

function scopeIdentity(scope: DemoInboxScope) {
  if (scope.viewer === "driver") {
    const driver = requireDriver(scope.driverId)
    return { organizationId: driver.organizationId, accountId: driver.id }
  }
  const organizationId = requireFleet(scope.organizationId).id
  const accountId = scope.accountId ?? managerId
  if (accountId !== managerId && !manualStaff.some((row) =>
    row.userId === accountId && row.organizationId === organizationId && row.employmentStatus === "active")) {
    throw new MessageDemoError("当前演示账号不属于此 DSP。", 403)
  }
  return { organizationId, accountId }
}

function recipientInScope(publication: Publication, organizationId: string, accountId: string) {
  return publication.recipients.find((recipient) => recipient.accountId === accountId &&
    (recipient.organizationIds ?? [publication.message.organizationId]).includes(organizationId))
}

function publish(
  message: Omit<DemoMessage, "createdAt"> & { createdAt?: string },
  accountIds: string[],
  phoneReminder?: { avoidRest: boolean; simulateRest: boolean },
  businessDetails?: SystemMessageDetails,
): MessagePublishResult {
  const state = currentState()
  const existing = state.publications.find((item) => item.message.id === message.id)
  if (existing) return {
    id: existing.message.id,
    duplicate: true,
    status: existing.cancelled ? "skipped" : "published",
    phoneReminderAt: existing.phoneReminderAt,
  }

  const publication: Publication = {
    message: { ...message, createdAt: message.createdAt ?? new Date().toISOString() },
    recipients: [...new Set(accountIds)].map((accountId) => ({ accountId, readAt: null })),
    businessDetails,
  }
  state.publications.unshift(publication)
  if (phoneReminder) {
    schedulePhoneReminder(publication, phoneReminder.avoidRest, phoneReminder.simulateRest)
  }
  return { id: message.id, duplicate: false, status: "published", phoneReminderAt: publication.phoneReminderAt }
}

function deliverDuePhoneReminders() {
  const state = currentState()
  const now = new Date().toISOString()
  for (const publication of state.publications) {
    if (publication.phoneReminderAt && publication.phoneReminderAt <= now) deliverPhoneReminder(publication, now)
  }
}

function cancelPublication(publication: Publication) {
  publication.cancelled = true
  delete publication.phoneReminderAt
}

function cancelPendingPhoneReminders(matches: (publication: Publication) => boolean) {
  const state = currentState()
  for (const publication of state.publications) {
    if (publication.phoneReminderAt && matches(publication)) delete publication.phoneReminderAt
  }
}

function senderId({ message }: Publication) {
  return (message.subject ?? message.system?.subject)?.id
}

function canRemind(recipient: PublicationRecipient, subjectId?: string) {
  const state = currentState()
  return recipient.readAt === null && !recipient.phoneRemindedAt && !recipient.reminderSuppressed &&
    !(subjectId && state.mutedSubjects?.get(recipient.accountId)?.has(subjectId))
}

export function setSubjectMuted(scope: DemoInboxScope, id: string, muted: boolean) {
  const state = currentState()
  if (scope.viewer !== "dsp") throw new MessageDemoError("仅 DSP 账号可设置消息免打扰。", 403)
  const { accountId } = scopeIdentity(scope)
  const subjectId = requireSubject(id).id
  const preferences = state.mutedSubjects ??= new Map<string, Set<string>>()
  const ids = preferences.get(accountId) ?? new Set<string>()
  if (muted) {
    ids.add(subjectId)
    preferences.set(accountId, ids)
    // The deadline is shared. Cancel only this recipient's pending reminder.
    for (const publication of state.publications) {
      if (!publication.phoneReminderAt || senderId(publication) !== subjectId) continue
      const recipient = publication.recipients.find(item => item.accountId === accountId)
      if (!recipient) continue
      recipient.reminderSuppressed = true
      if (!publication.recipients.some(item => canRemind(item, subjectId))) delete publication.phoneReminderAt
    }
  } else {
    ids.delete(subjectId)
    if (!ids.size) preferences.delete(accountId)
  }
  return { mutedSubjectIds: [...ids] }
}

function deliverPhoneReminder(publication: Publication, at: string) {
  delete publication.phoneReminderAt
  if (publication.cancelled || !messageWindow(Date.parse(at))(publication.message.createdAt)) return 0
  let remindedCount = 0
  const subjectId = senderId(publication)
  for (const recipient of publication.recipients) {
    if (!canRemind(recipient, subjectId)) continue
    recipient.phoneRemindedAt = at
    remindedCount++
  }
  return remindedCount
}

const restHour = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York", hour: "2-digit", hourCycle: "h23",
})

function inRestHours(time: Date) {
  const hour = Number(restHour.format(time))
  return hour >= 22 || hour < 8
}

function nextBoundary(from: Date, waitingForRest: boolean) {
  const time = new Date(from)
  time.setUTCSeconds(0, 0)
  while (inRestHours(time) !== waitingForRest) {
    time.setUTCMinutes(time.getUTCMinutes() + 1)
  }
  return time
}

function schedulePhoneReminder(publication: Publication, avoidRest: boolean, simulateRest = false) {
  const state = currentState()
  const subjectId = senderId(publication)
  // Keep the decision for this send even if the account unmutes before 08:00.
  for (const recipient of publication.recipients) {
    if (subjectId && state.mutedSubjects?.get(recipient.accountId)?.has(subjectId)) recipient.reminderSuppressed = true
    else delete recipient.reminderSuppressed
  }
  if (!publication.recipients.some(item => canRemind(item, subjectId))) return
  const now = new Date()
  const eventTime = avoidRest && simulateRest && !inRestHours(now) ? nextBoundary(now, true) : now
  if (avoidRest && inRestHours(eventTime)) {
    publication.phoneReminderAt = nextBoundary(eventTime, false).toISOString()
  } else {
    deliverPhoneReminder(publication, now.toISOString())
  }
}

export function simulatePhoneReminder(messageId: string) {
  const state = currentState()
  const publication = state.publications.find(({ message }) => message.id === messageId)
  if (!publication?.phoneReminderAt || publication.cancelled) {
    throw new MessageDemoError("这条消息没有待发送的手机提醒。", 409)
  }
  return { id: messageId, remindedCount: deliverPhoneReminder(publication, new Date().toISOString()) }
}

export function demoCatalog(): DemoCatalog {
  return { fleets, drivers }
}

export function demoHistory() {
  const state = currentState()
  deliverDuePhoneReminders()
  const visible = messageWindow()
  return state.publications
    .filter(({ message, cancelled }) => !cancelled && message.kind !== "training" && visible(message.createdAt))
    .map(({ message, recipients, phoneReminderAt }) => ({
      ...message,
      recipientCount: recipients.length,
      readCount: recipients.filter(({ readAt }) => readAt !== null).length,
      phoneReminderAt,
    }))
}

function messageSubjects() {
  const state = currentState()
  return state.subjects ??= initialMessageSubjects.map((subject) => ({ ...subject, names: { ...subject.names } }))
}

function requireSubject(id: string) {
  const canonicalId = canonicalSubjectId(id)
  const subject = messageSubjects().find((item) => item.id === canonicalId)
  if (!subject) throw new MessageDemoError("找不到该消息主体。", 404)
  return subject
}

export function demoMessageSubjects(): ManagedMessageSubject[] {
  const rules = demoMessageSettings()
  const drafts = recentAnnouncementDrafts()
  const usedShortIds = new Set<string>()
  return messageSubjects().map((subject) => {
    let number = Number.parseInt(subject.id.slice(0, 8), 16)
    let shortId = subject.id.slice(0, 8)
    // Subjects are appended and retained, so a collision assigns a new code without changing earlier ones.
    while (usedShortIds.has(shortId)) {
      number = (number + 1) >>> 0
      shortId = number.toString(16).padStart(8, "0")
    }
    usedShortIds.add(shortId)
    return {
      ...subject,
      shortId,
      defaultAvatar: defaultSubjectAvatar(subject.id),
      rules: rules.filter((rule) => rule.subjectId === subject.id).map(({ kind, name, enabled }) => ({ kind, name, enabled })),
      manualDraftCount: drafts.filter((draft) => !draft.publicationId && (draft.subjectId ?? DEFAULT_MANUAL_SUBJECT_ID) === subject.id).length,
    }
  }).sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id))
}

function validateSubjectAvatar(input: unknown) {
  if (input === undefined || input === "") return undefined
  if (typeof input !== "string") throw new MessageDemoError("请选择 JPG 或 PNG 图片。")
  if (input.length > 4 * Math.ceil(SUBJECT_AVATAR_MAX_BYTES / 3) + 30) {
    throw new MessageDemoError("头像大小不能超过 1 MB。")
  }
  const match = /^data:(image\/[a-z]+);base64,([A-Za-z0-9+/]+={0,2})$/.exec(input)
  if (!match || !SUBJECT_AVATAR_TYPES.some((type) => type === match[1])) {
    throw new MessageDemoError("请选择 JPG 或 PNG 图片。")
  }
  const [, type, encoded] = match
  const bytes = Buffer.from(encoded, "base64")
  if (bytes.length > SUBJECT_AVATAR_MAX_BYTES) throw new MessageDemoError("头像大小不能超过 1 MB。")
  const hasSignature = type === "image/png" ? bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
    : bytes.subarray(0, 3).toString("hex") === "ffd8ff"
  if (!hasSignature || bytes.toString("base64") !== encoded) throw new MessageDemoError("头像文件格式无效。")
  return input
}

export function saveMessageSubject(input: { names: MessageSubjectIdentity["names"]; avatar: unknown }, id: string | undefined, enabled: boolean) {
  const subjects = messageSubjects()
  const current = id ? requireSubject(id) : undefined
  // Allow editing other fields on subjects that already have an uploaded avatar.
  const avatar = input.avatar === current?.avatar ? current?.avatar : validateSubjectAvatar(input.avatar)
  if (current) {
    const saved = { ...current, names: input.names, avatar }
    subjects[subjects.indexOf(current)] = saved
    return saved
  }
  const subject = { names: input.names, avatar, id: randomUUID(), enabled,
    sortOrder: Math.max(0, ...subjects.map(({ sortOrder }) => sortOrder)) + 1 }
  subjects.push(subject)
  return subject
}

export function reorderMessageSubjects(orderedIds: string[]) {
  const subjects = messageSubjects()
  const knownIds = new Set(subjects.map(({ id }) => id))
  if (orderedIds.length !== subjects.length || new Set(orderedIds).size !== subjects.length ||
      orderedIds.some((id) => !knownIds.has(id))) {
    throw new MessageDemoError("消息主体列表已变化，请刷新后重新排序。", 409)
  }
  const positions = new Map(orderedIds.map((id, index) => [id, index + 1]))
  for (const subject of subjects) subject.sortOrder = positions.get(subject.id)!
  return { orderedIds }
}

export function setMessageSubjectEnabled(id: string, enabled: boolean) {
  const state = currentState()
  const subject = requireSubject(id)
  const associated = demoMessageSettings().filter((rule) => rule.subjectId === subject.id)
  if (!enabled) {
    const rules = state.rules ??= {}
    for (const rule of associated) rules[rule.kind] = { ...rule, enabled: false }
    cancelPendingPhoneReminders(({ message }) => (message.subject ?? message.system?.subject)?.id === subject.id ||
      associated.some((rule) => rule.kind === message.kind))
  }
  messageSubjects()[messageSubjects().indexOf(subject)] = { ...subject, enabled }
  return { id: subject.id, enabled, affected: enabled ? 0 : associated.length }
}

export function demoMessageSettings() {
  return Array.from(registeredRules.keys(), messageRule)
}

function messageRule(kind: SystemMessageKind): SystemMessageRule {
  const state = currentState()
  const registered = registeredRules.get(kind)
  if (!registered) throw new MessageDemoError("系统消息类型未登记。", 404)
  const saved = state.rules?.[kind]
  if (!saved) return registered
  const { title, body, enabled, allowDriverDrill, delayDuringRest } = saved
  const zh = { title: normalizeSystemTemplate(title), body: normalizeSystemTemplate(body) }
  const targetScope = saved.targetScope ?? (fleets.every(({ id }) => saved.organizationIds.includes(id)) ? "all" : "selected")
  const roleIds = saved.roleIds ?? registered.roleIds
  return {
    ...registered, ...zh, enabled, allowDriverDrill, delayDuringRest, targetScope,
    description: saved.description ?? registered.description,
    organizationIds: targetScope === "all" ? [] : saved.organizationIds,
    roleIds, recipients: systemRecipientRoleLabel(roleIds),
    translations: { ...registered.translations, ...saved.translations, zh },
    subjectId: saved.subjectId ?? registered.subjectId,
  }
}

type SystemRuleUpdate =
  Pick<SystemMessageRule, "title" | "body" | "enabled" | "allowDriverDrill" | "delayDuringRest" | "organizationIds" | "subjectId">
  & Partial<Pick<SystemMessageRule, "description" | "targetScope" | "roleIds" | "translations">>

export function saveMessageRule(kind: SystemMessageKind, input: SystemRuleUpdate) {
  const state = currentState()
  const previous = messageRule(kind)
  const subject = requireSubject(input.subjectId)
  if (input.enabled && !subject.enabled) {
    throw new MessageDemoError("请先启用该消息主体，再启用系统消息。", 409)
  }
  const requestedIds = [...new Set(input.organizationIds)].map((id) => requireFleet(id).id)
  const targetScope = input.targetScope ?? (fleets.every(({ id }) => requestedIds.includes(id)) ? "all" : "selected")
  const organizationIds = targetScope === "all" ? [] : requestedIds
  if (targetScope === "selected" && !organizationIds.length) throw new MessageDemoError("请至少选择一个目标 DSP。")

  const roleIds = [...new Set(input.roleIds ?? previous.roleIds)]
  if (!roleIds.length || roleIds.some((id) => !roleCatalog.some((role) => role.id === id))) {
    throw new MessageDemoError("请选择有效的目标角色。")
  }
  const templates = input.translations ?? { ...previous.translations, zh: { title: input.title, body: input.body } }
  const translations = {
    zh: normalizeRuleTemplate(templates.zh, previous),
    en: normalizeRuleTemplate(templates.en, previous),
    es: normalizeRuleTemplate(templates.es, previous),
  }
  const rule = {
    ...previous, ...input, ...translations.zh, translations, subjectId: subject.id, targetScope, organizationIds, roleIds,
    recipients: systemRecipientRoleLabel(roleIds), allowDriverDrill: previous.supportsDriverDrill && input.allowDriverDrill,
  }
  const rules = state.rules ??= {}
  rules[kind] = rule
  cancelPendingPhoneReminders(({ message }) => message.kind === kind && (
    !rule.enabled || previous.subjectId !== rule.subjectId || !systemRuleCovers(rule, message.organizationId)
  ))
  return rule
}

function normalizeRuleTemplate(template: SystemMessageTemplate, rule: SystemMessageRule) {
  for (const variable of `${template.title}\n${template.body}`.matchAll(/\{([^{}\n]+)\}/g)) {
    if (!rule.variables.includes(variable[1])) throw new MessageDemoError(`当前消息不支持变量 ${variable[0]}。`)
  }
  return { title: normalizeSystemTemplate(template.title), body: normalizeSystemTemplate(template.body) }
}

export function isSystemMessageKind(value: unknown): value is SystemMessageKind {
  return typeof value === "string" && registeredRules.has(value as SystemMessageKind)
}

function systemRuleCovers(rule: SystemMessageRule, organizationId: string) {
  return rule.targetScope === "all" || rule.organizationIds.includes(organizationId)
}

function systemSendAllowed(rule: SystemMessageRule, organizationId: string) {
  return rule.enabled && systemRuleCovers(rule, organizationId) && requireSubject(rule.subjectId).enabled &&
    mockSession.organizations.some(({ id, status }) => id === organizationId && status === "active")
}

function subjectSnapshot(message: DemoMessage): DemoMessage {
  const system = message.system
  if (!system?.topic || system.subject || !isSystemMessageKind(message.kind)) return message
  const initial = registeredRules.get(message.kind)
  const subject = initialMessageSubjects.find(({ id }) => id === initial?.subjectId)
  return subject ? { ...message, system: { ...system, subject: { id: subject.id, names: subject.names } } } : message
}

function messageForInbox(message: DemoMessage): DemoMessage {
  const snapshot = subjectSnapshot(message)
  if (!snapshot.system || !isSystemMessageKind(snapshot.kind)) return snapshot
  const metricLabels = new Set(registeredRules.get(snapshot.kind)?.content.metrics.map(({ label }) => label) ?? [])
  const visible = (field: "title" | "body") => {
    const value = snapshot[field]
    const brackets = [...value.matchAll(/【[^【】]*】/g)].flatMap((match) => [match.index!, match.index! + match[0].length - 1])
    const offset = (index: number) => index - brackets.filter((bracket) => bracket < index).length
    return {
      text: value.replace(/【([^【】]*)】/g, "$1"),
      ranges: snapshot.variableRanges?.[field]?.map(({ start, end }) => ({ start: offset(start), end: offset(end) })),
    }
  }
  const title = visible("title")
  const body = visible("body")
  return {
    ...snapshot, title: title.text, body: body.text,
    translations: snapshot.translations && { ...snapshot.translations, zh: { title: title.text, body: body.text } },
    variableRanges: snapshot.variableRanges && { ...snapshot.variableRanges, title: title.ranges, body: body.ranges },
    system: { ...snapshot.system, metrics: snapshot.system.metrics.filter(({ label }) => metricLabels.has(label)) },
  }
}

export function openSystemMessage(organizationId: string, messageId: string, accountId?: string) {
  const state = currentState()
  const record = demoInbox({ viewer: "dsp", organizationId, accountId }).messages.find((message) => message.id === messageId)
  if (!record?.system) throw new MessageDemoError("当前车队没有这条系统消息。", 404)
  return { record, details: state.publications.find(({ message }) => message.id === record.id)?.businessDetails }
}

export function systemMessageDetails(organizationId: string, messageId: string, level: string | null, accountId?: string) {
  const { record, details } = openSystemMessage(organizationId, messageId, accountId)
  if (level === "problem" && details?.problem) return { problem: details.problem }
  if (level === "drivers" && details?.drivers) {
    if (!record.system?.allowDriverDrill) throw new MessageDemoError("此消息只支持查看车队汇总。", 403)
    const fleetDriverIds = new Set(drivers.filter((driver) => driver.organizationId === organizationId).map(({ id }) => id))
    return { drivers: details.drivers.filter(({ id }) => fleetDriverIds.has(id)) }
  }
  throw new MessageDemoError("当前消息没有对应明细。", 404)
}

export function publishSystemDemo(kind: SystemDemoKind, organizationId: string, simulateRest: boolean, occurrence?: string) {
  const state = currentState()
  const fleet = requireFleet(organizationId)
  const event = systemDemoEvent(kind, fleet.id, drivers.filter((driver) => driver.organizationId === fleet.id), occurrence)
  if (!event) throw new MessageDemoError("当前车队没有该场景的演示业务数据。", 404)
  const rule = messageRule(kind)
  if (!systemSendAllowed(rule, fleet.id)) return { id: "", duplicate: false, status: "skipped" } satisfies MessagePublishResult
  const recipients = dspRecipients(rule.roleIds, [fleet.id])
  if (!recipients.length) return { id: "", duplicate: false, status: "skipped" } satisfies MessagePublishResult
  const { id, names, avatar } = requireSubject(rule.subjectId)
  const result = publish({
    id: event.id, kind, organizationId: fleet.id,
    ...systemMessageCopy(rule, event),
    system: {
      subject: { id, names, avatar: avatar ?? defaultSubjectAvatar(id) }, metrics: event.metrics, webPath: event.webPath, appAction: event.appAction,
      allowDriverDrill: rule.allowDriverDrill, snapshot: event.snapshot,
    },
  }, recipients.map(({ accountId }) => accountId), { avoidRest: rule.delayDuringRest, simulateRest }, event.details)
  if (!result.duplicate) {
    const publication = state.publications.find(({ message }) => message.id === event.id)
    if (publication) publication.demoContentVersion = SCENARIO_SAMPLE_VERSION
  }
  return result
}

function seedScenarioSamples(organizationId: string, variants: readonly number[]) {
  const state = currentState()
  const fleet = requireFleet(organizationId)
  const fleetDrivers = drivers.filter((driver) => driver.organizationId === fleet.id)
  const now = Date.now()
  const cutoff = messageCutoff(now)
  const day = 86_400_000
  const sampleTimes: Partial<Record<SystemMessageKind, number>> = {
    "pickup-task": now,
    "problem-due": now - day,
    "weekly-report": now - 7 * day,
    "monthly-drivers": now - 90 * day,
    "monthly-report": cutoff + day,
  }
  let created = 0
  let index = 0
  for (const rule of demoMessageSettings()) {
    // Historical demo samples cover every registered scene; live events still honor the rule state.
    const { id, names, avatar } = requireSubject(rule.subjectId)
    const subject = { id, names, avatar: avatar ?? defaultSubjectAvatar(id) }
    // One older snapshot checks that an expired unread message never reaches the inbox.
    const samples = rule.kind === "monthly-report" ? [...variants, 2] : variants
    for (const variant of samples) {
      const messageId = `app-inbox-preview-${fleet.id}-${rule.kind}-${variant}`
      const ordinaryTime = now - (variant * 24 * 60 + index++ * 17 + 2) * 60_000
      const sent = variant === 2 ? cutoff - day : variant === 0 ? sampleTimes[rule.kind] : undefined
      const createdAt = new Date(sent ?? ordinaryTime).toISOString()
      const event = inboxPreviewEvent(rule, fleet.id, fleetDrivers, messageId, variant)
      const system: SystemMessageContent = { ...event.system, subject, allowDriverDrill: rule.allowDriverDrill }
      const sample = {
        id: messageId, kind: rule.kind, organizationId: fleet.id, createdAt,
        ...systemMessageCopy(rule, event),
        system,
      }
      const existing = state.publications.find(({ message }) => message.id === messageId)
      if (existing) {
        if ((existing.sampleVersion ?? 0) < SCENARIO_SAMPLE_VERSION) {
          existing.message = { ...sample, createdAt: sent === undefined ? existing.message.createdAt : createdAt }
          existing.businessDetails = event.details
          existing.sampleVersion = SCENARIO_SAMPLE_VERSION
        }
        continue
      }
      publish(sample, [managerId], undefined, event.details)
      const publication = state.publications.find(({ message }) => message.id === messageId)
      if (publication) publication.sampleVersion = SCENARIO_SAMPLE_VERSION
      created++
      if (variant !== 2 && (variant === 1 || index % 5 === 0)) markMessageRead({ viewer: "dsp", organizationId: fleet.id }, messageId)
    }
  }
  return { created }
}

export function seedMessageInbox(organizationId: string) {
  return seedScenarioSamples(organizationId, [0, 1])
}

export function demoInbox(scope: DemoInboxScope) {
  const state = currentState()
  deliverDuePhoneReminders()
  const { organizationId, accountId } = scopeIdentity(scope)
  const visible = messageWindow()
  const messages = state.publications.flatMap((publication) => {
    const { message, cancelled } = publication
    const recipient = recipientInScope(publication, organizationId, accountId)
    return !cancelled && recipient && visible(message.createdAt)
      ? [{ ...messageForInbox(message), organizationId, readAt: recipient.readAt, phoneRemindedAt: recipient.phoneRemindedAt }]
      : []
  }).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const subjects = scope.viewer === "dsp" ? messageSubjects().filter((subject) => subject.enabled && (
    demoMessageSettings().some((rule) => rule.subjectId === subject.id) ||
    messages.some((message) => (message.subject ?? message.system?.subject)?.id === subject.id)
  )).sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id)).map(({ id, names, avatar }) => ({
    id, names, avatar: avatar ?? defaultSubjectAvatar(id),
  })) : undefined
  const withdrawnIds = state.publications.filter((publication) => publication.manual?.withdrawn && visible(publication.message.createdAt) &&
    recipientInScope(publication, organizationId, accountId)).map(({ message }) => message.id)
  const mutedSubjectIds = scope.viewer === "dsp" ? [...(state.mutedSubjects?.get(accountId) ?? [])] : undefined
  return { messages, subjects, mutedSubjectIds, unread: messages.filter(({ readAt }) => readAt === null).length, withdrawnIds }
}

export function openAssessment(organizationId: string, messageId: string, includeDrivers: boolean) {
  const record = demoInbox({ viewer: "dsp", organizationId }).messages.find((message) => message.id === messageId)
  const assessment = assessments.find(({ summary }) => summary.id === record?.assessment?.id)
  if (!assessment) throw new MessageDemoError("当前车队没有这份考核预警。", 404)
  const allowDriverDrill = record?.assessment?.allowDriverDrill !== false
  if (includeDrivers && !allowDriverDrill) throw new MessageDemoError("此考核消息只支持查看车队汇总。", 403)
  return { summary: { ...assessment.summary, allowDriverDrill }, rows: includeDrivers ? assessment.rows : [] }
}

export function markMessageRead(scope: DemoInboxScope, messageId: string, revision?: number) {
  const state = currentState()
  deliverDuePhoneReminders()
  const { organizationId, accountId } = scopeIdentity(scope)
  const visible = messageWindow()
  const publication = state.publications.find(({ message, cancelled }) => !cancelled && message.id === messageId && visible(message.createdAt))
  const recipient = publication && recipientInScope(publication, organizationId, accountId)
  if (!recipient) throw new MessageDemoError("当前账号没有这条消息。", 404)
  if (revision !== undefined && publication?.message.revision !== revision) return { readAt: recipient.readAt }
  recipient.readAt ??= new Date().toISOString()
  return { readAt: recipient.readAt }
}

export function markInboxRead(scope: DemoInboxScope) {
  const state = currentState()
  deliverDuePhoneReminders()
  const { organizationId, accountId } = scopeIdentity(scope)
  const readAt = new Date().toISOString()
  let updated = 0
  const visible = messageWindow(Date.parse(readAt))
  for (const publication of state.publications) {
    if (publication.cancelled || !visible(publication.message.createdAt)) continue
    const recipient = recipientInScope(publication, organizationId, accountId)
    if (recipient?.readAt === null) {
      recipient.readAt = readAt
      updated++
    }
  }
  return { updated }
}

function announcementAudience(input: AnnouncementAudience) {
  const targetScope = input.targetScope ?? "selected"
  const organizationIds = targetScope === "all" ? []
    : [...new Set(input.organizationIds ?? (input.organizationId ? [input.organizationId] : []))].map((id) => requireFleet(id).id)
  if (targetScope === "selected" && !organizationIds.length) throw new MessageDemoError("请至少选择一个目标 DSP。")
  const roleIds = [...new Set(input.roleIds ?? ["role-manager"])]
  const roles = roleCatalog.filter(({ id }) => roleIds.includes(id))
  if (!roles.length || roles.length !== roleIds.length) throw new MessageDemoError("请选择系统权限中已配置的目标角色。")
  return { targetScope, organizationIds, roles }
}

function dspRecipients(roles: string[], organizationIds?: string[]): PublicationRecipient[] {
  const eligibleOrganizations = new Set(organizationIds ??
    mockSession.organizations.filter(({ status }) => status === "active").map(({ id }) => id))
  const roleIds = new Set(roles)
  const recipients = new Map<string, Set<string>>()
  for (const staff of manualStaff) {
    if (staff.employmentStatus !== "active" || !eligibleOrganizations.has(staff.organizationId) ||
        !staff.roleIds.some((id) => roleIds.has(id))) continue
    const memberships = recipients.get(staff.userId) ?? new Set<string>()
    memberships.add(staff.organizationId)
    recipients.set(staff.userId, memberships)
  }
  return Array.from(recipients, ([accountId, memberships]) => ({ accountId, readAt: null, organizationIds: [...memberships] }))
}

function requireAnnouncementTranslations(content: AnnouncementContent) {
  const incomplete = firstIncompleteAnnouncementLanguage(content)
  if (incomplete) throw new MessageDemoError(`请补齐${announcementLanguageLabels[incomplete]}消息的标题和正文。`)
}

function createAnnouncementPublication(
  input: AnnouncementContent & AnnouncementAudience,
  sender: MessageSubjectIdentity,
  id: string,
  at: string,
): Publication & { manual: ManualRelease } {
  const { targetScope, organizationIds, roles } = announcementAudience(input)
  const { title, body, image, richText, translations } = input
  const content = { title, body, image, richText, translations, format: announcementFormat(input) }
  // Legacy calls without roles addressed the demo manager.
  const recipients = targetScope === "selected" && input.roleIds === undefined
    ? [{ accountId: managerId, readAt: null, organizationIds }]
    : dspRecipients(roles.map(({ id }) => id), targetScope === "selected" ? organizationIds : undefined)

  return {
    message: {
      id, kind: "announcement", organizationId: organizationIds[0] ?? mockSession.currentOrganizationId, title, body, image, richText, translations, createdAt: at, revision: 1,
      subject: { id: sender.id, names: { ...sender.names }, avatar: sender.avatar ?? defaultSubjectAvatar(sender.id) },
      publisherName: mockSession.user.name,
    },
    manual: {
      targetScope, organizationIds, roles, delayDuringRest: input.delayDuringRest === true, revision: 1,
      history: [{ action: "published", actor: mockSession.user.name, at, revision: 1, content }],
    },
    recipients,
  }
}

export function publishAnnouncement(input: AnnouncementContent & AnnouncementAudience, simulateRest = false): MessagePublishResult {
  const state = currentState()
  requireAnnouncementTranslations(input)
  const sender = requireSubject(input.subjectId ?? DEFAULT_MANUAL_SUBJECT_ID)
  if (!sender.enabled) throw new MessageDemoError("消息主体已禁用，请先启用或更换主体。", 409)
  const id = randomUUID()
  const publication = createAnnouncementPublication(input, sender, id, new Date().toISOString())
  state.publications.unshift(publication)
  schedulePhoneReminder(publication, input.delayDuringRest === true, simulateRest)
  return { id, duplicate: false, status: "published", phoneReminderAt: publication.phoneReminderAt }
}

function manualRelease(publication: Publication): ManualRelease {
  const { message } = publication
  return publication.manual ??= {
    organizationIds: [message.organizationId],
    roles: roleCatalog.filter(({ id }) => id === "role-manager"),
    delayDuringRest: false,
    revision: 1,
    history: [{
      action: "published", actor: message.publisherName ?? "—", at: message.createdAt, revision: 1,
      content: { title: message.title, body: message.body, image: message.image, richText: message.richText, translations: message.translations },
    }],
  }
}

function requireAnnouncement(id: string) {
  const state = currentState()
  deliverDuePhoneReminders()
  const publication = state.publications.find(({ message }) => message.id === id && message.kind === "announcement")
  if (!publication) throw new MessageDemoError("找不到该人工消息。", 404)
  return publication
}

function applyAnnouncementUpdate(publication: Publication, content: AnnouncementContent, revision: number, at: string) {
  updateAnnouncementContent(publication, content, revision)
  publication.message.updatedAt = at
  for (const recipient of publication.recipients) {
    delete recipient.phoneRemindedAt
  }
}

function updateAnnouncementContent(publication: Publication, content: AnnouncementContent, revision: number) {
  const { title, body, image, richText, translations } = content
  Object.assign(publication.message, { title, body, image, richText, translations, revision })
}

export function updateAnnouncement(id: string, content: AnnouncementContent, expectedRevision: number) {
  const publication = requireAnnouncement(id)
  const release = manualRelease(publication)
  if (release.withdrawn || release.revision !== expectedRevision) {
    throw new MessageDemoError("消息状态或版本已变化，请重新打开详情。", 409)
  }
  if (publication.message.subject && !requireSubject(publication.message.subject.id).enabled) {
    throw new MessageDemoError("消息主体已禁用，暂时无法更新通知。", 409)
  }
  requireAnnouncementTranslations(content)
  const now = new Date().toISOString()
  const revision = ++release.revision
  release.history.push({ action: "updated", actor: mockSession.user.name, at: now, revision, content })
  applyAnnouncementUpdate(publication, content, revision, now)
  // An update replaces the reminder already scheduled for this message.
  if (!publication.phoneReminderAt) schedulePhoneReminder(publication, release.delayDuringRest)
  return { id, revision, phoneReminderAt: publication.phoneReminderAt }
}

export function withdrawAnnouncement(id: string) {
  const publication = requireAnnouncement(id)
  const release = manualRelease(publication)
  if (!release.withdrawn) {
    release.withdrawn = true
    cancelPublication(publication)
    release.history.push({ action: "withdrawn", actor: mockSession.user.name, at: new Date().toISOString(), revision: release.revision })
  }
  return { id }
}

export function recentAnnouncementDrafts() {
  const visible = messageWindow()
  return announcementDrafts().filter(draft => visible(draft.updatedAt))
}

function announcementDrafts() {
  const state = currentState()
  return state.announcements ??= []
}

function announcementForManagement(publication: Publication): AnnouncedMessage {
  const { message, recipients } = publication
  const release = manualRelease(publication)
  const latest = release.history.findLast((entry) => entry.content)?.content
  const latestPublishedAt = release.history.findLast(({ action }) => action === "published" || action === "updated")?.at ?? message.createdAt
  return {
    ...message, ...latest, format: announcementFormat(latest ?? message),
    targetScope: release.targetScope ?? "selected", organizationIds: release.organizationIds, roles: release.roles, delayDuringRest: release.delayDuringRest,
    revision: release.revision, history: release.history, latestPublishedAt, updatedAt: release.history.at(-1)?.at,
    recipientCount: recipients.length,
    readCount: recipients.filter(({ readAt }) => readAt !== null).length,
    recipients: recipients.map(({ accountId, organizationIds }) => ({ accountId, organizationIds: organizationIds ?? [message.organizationId] })),
  }
}

export function demoManualMessages(): ManualMessageRow[] {
  const state = currentState()
  deliverDuePhoneReminders()
  const visible = messageWindow()
  const rows: ManualMessageRow[] = []
  const draftIdsByPublication = new Map<string, string>()

  for (const draft of announcementDrafts()) {
    if (draft.publicationId) draftIdsByPublication.set(draft.publicationId, draft.id)
    else if (visible(draft.updatedAt)) rows.push({ id: draft.id, status: "draft", draft })
  }

  for (const record of state.publications) {
    if (record.message.kind !== "announcement" || !visible(record.message.createdAt)) continue
    const publication = announcementForManagement(record)
    const id = draftIdsByPublication.get(publication.id) ?? publication.id
    const status = record.manual?.withdrawn ? "withdrawn" : "published"
    rows.push({ id, status, publication })
  }

  const rowTime = (row: ManualMessageRow) => row.status === "draft" ? row.draft.updatedAt : row.publication.createdAt
  return rows.sort((a, b) => rowTime(b).localeCompare(rowTime(a)))
}

export function saveAnnouncementDraft(input: AnnouncementContent & AnnouncementAudience, id?: string) {
  announcementAudience(input)
  requireSubject(input.subjectId ?? DEFAULT_MANUAL_SUBJECT_ID)
  const drafts = announcementDrafts()
  const updatedAt = new Date().toISOString()
  if (id) {
    const draft = drafts.find((item) => item.id === id)
    if (!draft) throw new MessageDemoError("找不到该人工消息。", 404)
    if (draft.publicationId) throw new MessageDemoError("请在已发布消息的详情中查看发布记录。", 409)
    Object.assign(draft, input, { updatedAt })
    return draft
  }
  const draft = { ...input, updatedAt, id: randomUUID() }
  drafts.unshift(draft)
  return draft
}

export function publishAnnouncementDraft(id: string, simulateRest = false, expectedUpdatedAt?: string) {
  const draft = announcementDrafts().find((item) => item.id === id)
  if (!draft) throw new MessageDemoError("找不到该人工消息。", 404)
  if (draft.publicationId) return { id: draft.publicationId, duplicate: true }
  if (expectedUpdatedAt && draft.updatedAt !== expectedUpdatedAt) {
    throw new MessageDemoError("草稿已变化，请重新确认发布范围。", 409)
  }
  const result = publishAnnouncement(draft, simulateRest)
  draft.publicationId = result.id
  draft.updatedAt = new Date().toISOString()
  return result
}

export function deleteAnnouncementDraft(id: string, expectedUpdatedAt: string) {
  const state = currentState()
  const drafts = announcementDrafts()
  const index = drafts.findIndex((draft) => draft.id === id)
  if (index === -1) return { id }

  const draft = drafts[index]
  if (draft.publicationId) throw new MessageDemoError("消息已发布，无法删除草稿。", 409)
  if (draft.updatedAt !== expectedUpdatedAt) {
    throw new MessageDemoError("草稿已更新，请重新确认要删除的内容。", 409)
  }

  if (id.startsWith("manual-sample-")) (state.deletedManualSampleIds ??= new Set()).add(id)
  drafts.splice(index, 1)
  return { id }
}

function feedbackIdentity(organizationId: string, accountId?: string) {
  const { accountId: userId } = scopeIdentity({ viewer: "dsp", organizationId, accountId })
  const userName = userId === managerId ? mockSession.user.name
    : initialStaffRows.find(row => row.userId === userId && row.organizationId === organizationId)!.name
  return { userId, userName, organizationId }
}

// Keep submitted turns across hot reloads. Legacy Web turns used the default demo account.
state.feedback = state.feedback.filter(entry => !entry.id.startsWith("feedback-sample-"))
  .map(entry => entry.userId ? entry : {
    ...entry, ...feedbackIdentity(entry.organizationId), source: "Web", answeredAt: entry.createdAt,
  })
state.feedback.push(...feedbackSamples())

function retainedFeedback() {
  const state = currentState()
  const cutoff = feedbackCutoff(new Date()).toISOString()
  state.feedback = state.feedback.filter(entry => entry.createdAt >= cutoff)
  return state.feedback
}

export function submitFeedback(organizationId: string, question: string, accountId?: string,
  turn?: { id: string; answer: string; sentAt: string; source?: FeedbackEntry["source"] }) {
  const state = currentState()
  const identity = feedbackIdentity(organizationId, accountId)
  const source = turn ? turn.source ?? "App" : "Web"
  const id = turn ? `${source.toLowerCase()}-${identity.userId}-${organizationId}-${turn.id}` : randomUUID()
  const existing = retainedFeedback().find(entry => entry.id === id)
  if (existing) return existing
  const now = new Date()
  const sent = turn ? new Date(turn.sentAt) : now
  if (Number.isNaN(sent.getTime()) || sent < feedbackCutoff(now)) throw new MessageDemoError("反馈时间无效或已过期。")
  const createdAt = sent > now ? now.toISOString() : sent.toISOString()
  const entry: FeedbackEntry = {
    id, ...identity, createdAt, question, source,
    // The demo assistant generates its answer locally and can sync the turn after reconnecting.
    answeredAt: turn ? createdAt : new Date().toISOString(),
    answer: turn?.answer ?? (question.includes("申诉")
      ? "请打开「财务结算 → 理赔申诉查询」，按申诉工单号查找。"
      : "已记录你的反馈。你可以在消息中心打开相关通知查看详情。"),
  }
  state.feedback.unshift(entry)
  return entry
}

export function demoFeedback(organizationId?: string, accountId?: string) {
  const viewer = organizationId ? feedbackIdentity(organizationId, accountId) : undefined
  return retainedFeedback()
    .filter(entry => viewer
      ? entry.organizationId === viewer.organizationId && entry.userId === viewer.userId
      : fleets.some(fleet => fleet.id === entry.organizationId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function recordFeedbackExport(details: Omit<FeedbackExportLog, "actorId" | "createdAt">) {
  const state = currentState()
  const records = state.feedbackExports ??= []
  records.push({ ...details, actorId: mockSession.user.id, createdAt: new Date().toISOString() })
}

function seedManualAnnouncementSamples() {
  const state = currentState()
  const draftRecords = announcementDrafts()
  const sender = initialMessageSubjects.find(({ id }) => id === DEFAULT_MANUAL_SUBJECT_ID)!
  const now = Date.now()
  const timestamp = (hoursAgo: number) => new Date(now - hoursAgo * 3_600_000).toISOString()

  // Only move untouched fixtures from the original, tightly grouped seed batch.
  const anchor = state.publications.find(p => p.message.id === "manual-sample-packing-kit-pickup")
  const seedTime = anchor && Date.parse(anchor.message.createdAt)
  const legacyHours = new Map([["station-handoff-guide", 0.25], ["station-safety-posters", 0.5], ["driver-training", 15]])
  for (const sample of manualAnnouncementSamples) {
    const id = `manual-sample-${sample.id}`
    if (state.deletedManualSampleIds?.has(id)) continue
    if (draftRecords.some((draft) => draft.id === id)) continue
    const existing = state.publications.find(({ message }) => message.id === id)
    if (existing) {
      const oldHours = legacyHours.get(sample.id)
      if (seedTime && oldHours !== undefined && !existing.cancelled && existing.manual?.history.length === 1 &&
        Date.parse(existing.message.createdAt) === seedTime - oldHours * 3_600_000) {
        existing.message.createdAt = new Date(seedTime - sample.hoursAgo * 3_600_000).toISOString()
        existing.manual.history[0].at = existing.message.createdAt
      }
      continue
    }

    const content = manualSampleContent(sample.copy, sample.attachments)
    const updatedAt = timestamp(sample.hoursAgo)
    const audience = { ...sample.audience, subjectId: sender.id, delayDuringRest: sample.delayPhoneReminder === true }
    if (sample.status === "draft") {
      draftRecords.push({ ...content, ...audience, id, updatedAt })
      continue
    }

    const previous = sample.previous ?? []
    const publishAt = timestamp(sample.hoursAgo + previous.length + (sample.status === "withdrawn" ? 1 : 0))
    const publication = createAnnouncementPublication({ ...content, ...audience }, sender, id, publishAt)
    if (audience.delayDuringRest) schedulePhoneReminder(publication, true, true)
    if (previous.length) {
      const versions = previous.map((copy) => manualSampleContent(copy, sample.attachments))
      versions.push(content)
      publication.manual.history = versions.map((entry, index) => ({
        action: index === 0 ? "published" : "updated",
        actor: mockSession.user.name,
        at: timestamp(sample.hoursAgo + versions.length - 1 - index),
        revision: index + 1,
        content: entry,
      }))
      publication.manual.revision = versions.length
      publication.message.revision = versions.length
      publication.message.updatedAt = updatedAt
    }
    if (sample.status === "withdrawn") {
      publication.manual.withdrawn = true
      cancelPublication(publication)
      publication.manual.history.push({
        action: "withdrawn", actor: mockSession.user.name, at: updatedAt, revision: publication.manual.revision,
      })
    }
    if (sample.read) {
      const reader = publication.recipients.find(({ accountId }) => accountId === managerId)
      if (reader) reader.readAt = timestamp(sample.hoursAgo - 0.5)
    }
    state.publications.push(publication)
  }
}

export function resetMessageDemo() {
  const state = currentState()
  state.mutedSubjects = undefined
  state.publications = []
  state.feedback = feedbackSamples()
  state.feedbackExports = []
  state.subjects = undefined
  state.rules = {}
  state.announcements = []
  state.deletedManualSampleIds = undefined
  for (const fleet of fleets) seedScenarioSamples(fleet.id, [0])
  seedManualAnnouncementSamples()
}

// A hot reload can carry messages queued under the previous inbox scheduling rule.
for (const publication of state.publications) {
  const previous = publication as Publication & { deliverAt?: string; canSimulateDelivery?: boolean }
  const release = publication.manual as (ManualRelease & {
    pending?: { content: AnnouncementContent; revision: number; deliverAt: string }
  }) | undefined
  if (previous.deliverAt && !publication.cancelled) {
    if (release?.targetScope === "all") publication.recipients = dspRecipients(release.roles.map(({ id }) => id))
    publication.phoneReminderAt = previous.deliverAt
  }
  if (release?.pending && !publication.cancelled) {
    applyAnnouncementUpdate(publication, release.pending.content, release.pending.revision, release.history.at(-1)?.at ?? publication.message.createdAt)
    publication.phoneReminderAt = release.pending.deliverAt
  }
  if (release) delete release.pending
  delete previous.deliverAt
  delete previous.canSimulateDelivery
}

for (const publication of state.publications) {
  const { message } = publication
  if (publication.demoContentVersion || !message.id.startsWith("system-") || !systemDemoKinds.some((kind) => kind === message.kind)) continue
  const kind = message.kind as SystemDemoKind
  const event = systemDemoEvent(kind, message.organizationId, drivers.filter(({ organizationId }) => organizationId === message.organizationId))
  if (!event) continue
  const rule = messageRule(kind)
  publication.message = {
    ...message,
    ...systemMessageCopy(rule, event),
    system: message.system ? { ...message.system, metrics: event.metrics } : undefined,
  }
  publication.businessDetails = event.details
  publication.demoContentVersion = SCENARIO_SAMPLE_VERSION
}

for (const fleet of fleets) seedScenarioSamples(fleet.id, [0])
seedManualAnnouncementSamples()

// Match the existing copy before adding ranges to samples retained across a reload.
for (const { message } of state.publications) {
  if ((message.variableRanges?.body && (!message.translations?.es || message.variableRanges.bodyEs)) || !message.system || !isSystemMessageKind(message.kind)) continue
  const rule = messageRule(message.kind)
  const initial = registeredRules.get(message.kind)!
  const fleetDrivers = drivers.filter(({ organizationId }) => organizationId === message.organizationId)
  const prefix = `app-inbox-preview-${message.organizationId}-${message.kind}-`
  const event = message.id.startsWith(prefix)
    ? inboxPreviewEvent(rule, message.organizationId, fleetDrivers, message.id, Number(message.id.slice(prefix.length)))
    : systemDemoKinds.some((kind) => kind === message.kind)
      ? systemDemoEvent(message.kind as SystemDemoKind, message.organizationId, fleetDrivers)
      : undefined
  if (!event) continue
  const candidates = [systemMessageCopy(rule, event), systemMessageCopy(initial, event)]
  const ranges: Partial<Record<SystemCopyField, SystemVariableRange[]>> = { ...message.variableRanges }
  for (const field of systemCopyFields) {
    if (typeof message[field] === "string") ranges[field] ??= candidates.find((copy) => copy[field] === message[field])?.variableRanges[field]
  }
  if (!ranges.body && message.id.startsWith(prefix)) ranges.body = legacyPreviewBodyRanges(message.kind, message.body)
  if (message.translations?.es) {
    const spanish = message.translations.es
    ranges.titleEs ??= candidates.find(copy => copy.translations.es.title === spanish.title)?.variableRanges.titleEs
    ranges.bodyEs ??= candidates.find(copy => copy.translations.es.body === spanish.body)?.variableRanges.bodyEs
  }
  message.variableRanges = ranges
}
