export const upstreamMessageKinds = [
  "pickup-task", "problem-pending", "problem-due", "claim-supplement", "claim-due",
  "driver-registration", "driver-update", "withdrawal-enable", "withdrawal-disable",
  "pod-alert", "delivery-exception", "daily-report", "weekly-report", "monthly-report", "monthly-drivers",
] as const
export type UpstreamMessageKind = typeof upstreamMessageKinds[number]
export type SystemMessageKind = UpstreamMessageKind | `scene:${string}`
export type MessageKind = SystemMessageKind | "announcement" | "training" | "assessment" | "shift"

export interface MessageSubjectIdentity {
  id: string
  names: { zh: string; en: string; es: string }
  avatar?: string
}

export interface MessageSubject extends MessageSubjectIdentity {
  enabled: boolean
  sortOrder: number
}

export interface ManagedMessageSubject extends MessageSubject {
  shortId: string
  defaultAvatar?: string
  rules: Array<{ kind: SystemMessageKind; name: string; enabled: boolean }>
  manualDraftCount: number
}

export const SUBJECT_AVATAR_TYPES = ["image/jpeg", "image/png"] as const
export const SUBJECT_AVATAR_MAX_BYTES = 1024 * 1024

export const systemDemoKinds = ["problem-due", "claim-supplement", "delivery-exception"] as const
export type SystemDemoKind = typeof systemDemoKinds[number]

export const METRIC_NAME_MAX_LENGTH = 200
export type MetricLabels = Record<AnnouncementLocale, string>
export type MetricNames = Record<"summary" | "drivers", Record<string, MetricLabels>>

export interface MessageMetric {
  code?: string
  label: string
  labelEn?: string
  translations?: Record<AnnouncementLocale, { label: string; value: string | number }>
  value: string | number
}

export interface SystemMessageContent {
  driverMetricNames?: MetricNames["drivers"]
  businessId?: string
  sceneCode?: string
  canNavigate?: boolean
  definitionVersion?: number
  sceneVersion?: number
  webTarget?: keyof typeof import("./message-scene").webTargets
  appTarget?: keyof typeof import("./message-scene").appTargets
  detailSource?: string
  subject?: MessageSubjectIdentity
  topic?: string
  topicEn?: string
  metrics: MessageMetric[]
  webPath: string
  appAction: "problem-detail" | "web-guide" | "driver-drill" | "operations" | "summary"
  webActionLabel?: string
  webGuideKind?: "withdrawal"
  allowDriverDrill: boolean
  snapshot?: { start: string; end: string; version: string }
}

export interface SystemMessageDetails {
  driverSnapshot?: import("./message-scene").DriverRow[]
  problem?: { taskId: string; waybill: string; driver: string; type: string; typeEn: string; instruction: string; instructionEn: string; deadline: string }
  drivers?: Array<{ id: string; name: string; metrics: MessageMetric[] }>
}

export type DemoInboxScope =
  | { viewer: "dsp"; organizationId: string; accountId?: string }
  | { viewer: "driver"; driverId: string }

export interface DemoDriver {
  id: string
  organizationId: string
  name: string
  route: string
}

export interface AssessmentSummary {
  id: string
  organizationId: string
  week: string
  start: string
  end: string
  version: string
  metric: string
  signed: number
  assigned: number
  rate: number
  target: number
  allowDriverDrill?: boolean
}

export type SystemVariableRange = { start: number; end: number }
export type SystemCopyField = "title" | "body" | "titleEn" | "bodyEn" | "titleEs" | "bodyEs"

export interface DemoMessage {
  id: string
  kind: MessageKind
  title: string
  titleEn?: string
  body: string
  bodyEn?: string
  localizedVariables?: boolean
  variableRanges?: Partial<Record<SystemCopyField, SystemVariableRange[]>>
  image?: string
  richText?: AnnouncementDocument
  translations?: AnnouncementTranslations
  subject?: MessageSubjectIdentity
  publisherName?: string
  revision?: number
  updatedAt?: string
  organizationId: string
  createdAt: string
  assessment?: AssessmentSummary
  shift?: { driverId: string; date: string; start: string; end: string }
  system?: SystemMessageContent
}

export interface InboxMessage extends DemoMessage {
  readAt: string | null
  phoneRemindedAt?: string
  phoneReminderLanguage?: AnnouncementLocale
}

export interface DemoPublication extends DemoMessage {
  recipientCount: number
  readCount: number
  phoneReminderAt?: string
}

export interface SystemMessageRule {
  definitionVersion?: number
  scene?: import("./message-scene").Scene
  kind: SystemMessageKind
  subjectId: string
  name: string
  trigger: string
  description: string
  recipients: string
  roleIds: string[]
  referenceFrequency: string
  referenceTime: string
  variables: string[]
  title: string
  body: string
  translations: SystemMessageTranslations
  metricNames: MetricNames
  supportsDriverDrill: boolean
  allowDriverDrill: boolean
  enabled: boolean
  delayDuringRest: boolean
  targetScope: AnnouncementTargetScope
  organizationIds: string[]
  content: {
    dimension: string
    webEntry: string
    appEntry: string
    sampleVariables: Record<string, string>
    metrics: MessageMetric[]
    driverFields: string[]
    previewDrivers?: SystemMessageDetails["drivers"]
  }
}

export const REST_DO_NOT_DISTURB_DESCRIPTION = "消息立即进入收件箱。开启后，每日 22:00 至次日 08:00 暂停手机提醒，休息时段结束后仅提醒仍未读的用户。"
export const MESSAGE_TITLE_MAX_LENGTH = 200
export const MESSAGE_BODY_MAX_LENGTH = 5000

export interface MessagePublishResult {
  id: string
  duplicate: boolean
  status: "published" | "skipped"
  reason?: "ZERO_RESULT"
  phoneReminderAt?: string
}

export type AnnouncementFormat = "text" | "image-text" | "image"

export type AnnouncementMark =
  | { type: "bold" | "italic" | "underline" }
  | { type: "link"; attrs: { href: string } }
  | { type: "textStyle"; attrs: { color: string } }

export type AnnouncementNode =
  | { type: "text"; text: string; marks?: AnnouncementMark[] }
  | { type: "hardBreak" }
  | { type: "image"; attrs: { src: string } }
  | { type: "heading"; content?: AnnouncementNode[]; attrs: { level: 2 } }
  | { type: "paragraph" | "bulletList" | "orderedList" | "listItem"; content?: AnnouncementNode[]; attrs?: { start: number } }

export interface AnnouncementDocument {
  type: "doc"
  content: AnnouncementNode[]
}

export const announcementLocales = ["zh", "en", "es"] as const
export type AnnouncementLocale = typeof announcementLocales[number]

export type SystemMessageTemplate = { title: string; body: string }
export type SystemMessageTranslations = Record<AnnouncementLocale, SystemMessageTemplate>

export interface AnnouncementVersion {
  title: string
  body: string
  image?: string
  richText?: AnnouncementDocument
  format?: AnnouncementFormat
}

export type AnnouncementTranslations = Partial<Record<AnnouncementLocale, AnnouncementVersion>>

export interface AnnouncementContent extends AnnouncementVersion {
  translations?: AnnouncementTranslations
}

export type AnnouncementTargetScope = "all" | "selected"

export interface AnnouncementAudience {
  targetScope?: AnnouncementTargetScope
  organizationId?: string
  organizationIds?: string[]
  roleIds?: string[]
  subjectId?: string
  delayDuringRest?: boolean
}

export interface AnnouncementDraft extends AnnouncementContent, AnnouncementAudience {
  id: string
  updatedAt: string
  publicationId?: string
}

export interface AnnouncementHistoryEntry {
  action: "published" | "updated" | "withdrawn"
  actor: string
  at: string
  revision: number
  content?: AnnouncementContent
}

export interface AnnouncedMessage extends DemoPublication {
  latestPublishedAt: string
  targetScope?: AnnouncementTargetScope
  organizationIds: string[]
  roles: Array<{ id: string; name: string }>
  delayDuringRest: boolean
  revision: number
  format: AnnouncementFormat
  history: AnnouncementHistoryEntry[]
  recipients: Array<{ accountId: string; organizationIds: string[] }>
}

export type ManualMessageRow =
  | { id: string; status: "draft"; draft: AnnouncementDraft }
  | { id: string; status: "published" | "withdrawn"; publication: AnnouncedMessage }

export interface DemoInbox {
  mutedSubjectIds?: string[]
  subjects?: MessageSubjectIdentity[]
  messages: InboxMessage[]
  unread: number
  withdrawnIds?: string[]
}

export const ANNOUNCEMENT_IMAGE_MAX_BYTES = 2 * 1024 * 1024

export function announcementFormat(content: Pick<AnnouncementContent, "format" | "image" | "body">): AnnouncementFormat {
  return content.format ?? (content.image ? (content.body ? "image-text" : "image") : "text")
}

export interface AssessmentDetails {
  summary: AssessmentSummary
  rows: Array<DemoDriver & { signed: number; assigned: number; rate: number }>
}

export interface DemoCatalog {
  configuredRoles: string[]
  fleets: Array<{ id: string; name: string }>
  drivers: DemoDriver[]
}

export interface FeedbackEntry {
  id: string
  userId: string
  userName: string
  avatar?: string
  source: "App" | "Web"
  answeredAt: string
  organizationId: string
  createdAt: string
  question: string
  answer: string | null
}

export const MESSAGE_DEMO_ENABLED =
  process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_DSP_MESSAGE_DEMO === "1"
