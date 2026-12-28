import { DSP_APPLICATION, messageApplications } from "@/features/message-center/message-applications"
import { hasAdminAccess } from "@/features/message-center/admin-session"
import { ANNOUNCEMENT_IMAGE_MAX_BYTES, MESSAGE_BODY_MAX_LENGTH, MESSAGE_DEMO_ENABLED, MESSAGE_TITLE_MAX_LENGTH, announcementFormat, announcementLocales, type SystemMessageKind, type AnnouncementAudience, type AnnouncementContent, type AnnouncementDocument, type AnnouncementMark, type AnnouncementNode, type AnnouncementTranslations, type AnnouncementVersion, type DemoInboxScope } from "@/features/message-center/demo-types"
import { announcementLanguageLabels, announcementLink, isAnnouncementTextColor, summarizeAnnouncement, trimAnnouncementDocument } from "@/features/message-center/announcement-content"
import {
  registerPhoneLanguage, fleetAccess, managementAccess, withManagementApplication, roleSnapshot, saveRoleSnapshot, resetFeedbackDemo,
  recentAnnouncementDrafts,
  deleteAnnouncementDraft,
  demoCatalog,
  demoFeedback,
  demoHistory,
  demoInbox,
  demoManualMessages,
  messagePreviewSettings,
  demoMessageSubjects,
  isSystemMessageKind,
  markInboxRead,
  markMessageRead,
  MessageDemoError,
  openAssessment,
  publishAnnouncement,
  publishAnnouncementDraft,
  publishSystemDemo,
  resetMessageDemo,
  reorderMessageSubjects,
  saveAnnouncementDraft,
  saveMessageRule,
  saveMessageSubject,
  seedMessageInbox,
  setMessageSubjectEnabled,
  setSubjectMuted,
  simulatePhoneReminder,
  submitFeedback,
  systemMessageDetails,
  updateAnnouncement,
  withdrawAnnouncement,
  withMessageStore,
} from "@/features/message-center/demo-service"
import { mockSession } from "@/mocks/session"
import { exportAnnouncementReceipts } from "@/features/message-center/announcement-export"
import { exportFeedback } from "@/features/message-center/feedback-export"

const allowedOrigins = new Set([
  ...(process.env.NODE_ENV === "production" ? [] : [
    "http://localhost:8765",
    "http://127.0.0.1:8765",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
  ]),
  ...(process.env.DSP_MESSAGE_DEMO_ORIGINS ?? "").split(",").map((origin) => origin.trim()).filter(Boolean),
])

function headersFor(request: Request) {
  const headers = new Headers({ "Cache-Control": "no-store", Vary: "Origin" })
  const origin = request.headers.get("Origin")
  if (origin && allowedOrigins.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin)
    headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
    headers.set("Access-Control-Allow-Headers", "Content-Type")
  }
  return headers
}

function authorizeDemo(request: Request) {
  if (!MESSAGE_DEMO_ENABLED) throw new MessageDemoError("演示服务未启用。", 404)
  const url = new URL(request.url)
  const origin = request.headers.get("Origin")
  if (origin && origin !== url.origin && !allowedOrigins.has(origin)) {
    const host = request.headers.get("Host")
    if (!host || origin !== `${url.protocol}//${host}`) {
      throw new MessageDemoError("该演示入口未获授权。", 403)
    }
  }
}

async function authorizeManagement() {
  if (!mockSession.systemRoleIds.length) throw new MessageDemoError("当前账号没有系统管理工作空间。", 403)
  if (!(await hasAdminAccess())) throw new MessageDemoError("请登录系统管理。", 401)
}

async function reply(request: Request, managed: boolean, operation: () => unknown) {
  const headers = headersFor(request)
  try {
    authorizeDemo(request)
    if (managed) await authorizeManagement()
    const result = await withMessageStore(operation)
    if (result instanceof Response) {
      headers.forEach((value, key) => result.headers.set(key, value))
      return result
    }
    return Response.json(result, { headers })
  } catch (error) {
    if (!(error instanceof MessageDemoError)) throw error
    return Response.json({ error: error.message }, { status: error.status, headers })
  }
}

function field(value: unknown, label: string, maxLength = 120) {
  const text = typeof value === "string" ? value.trim() : ""
  if (!text || text.length > maxLength) throw new MessageDemoError(`${label}不能为空，且最多允许 ${maxLength} 个字符。`)
  return text
}

function scopeFor(viewer: unknown, organizationId: unknown, driverId: unknown, accountId?: unknown): DemoInboxScope {
  if (viewer === "driver") return { viewer, driverId: field(driverId, "司机") }
  if (viewer === "dsp") return {
    viewer, organizationId: field(organizationId, "车队"),
    accountId: accountId == null ? undefined : field(accountId, "演示账号"),
  }
  throw new MessageDemoError("请选择有效的演示账号。")
}

export function OPTIONS(request: Request) {
  return new Response(null, { status: 204, headers: headersFor(request) })
}

function requireAccess(allowed: boolean) {
  if (!allowed) throw new MessageDemoError("当前角色无权执行此操作。", 403)
}

function applicationCode(query: URLSearchParams, management: boolean) {
  const codes = query.getAll("appCode")
  if (codes.length > 1) throw new MessageDemoError("应用编码重复。")
  // Old single-application clients only ever addressed DSP.
  if (!codes.length && (!management || messageApplications.length === 1)) return DSP_APPLICATION
  const code = field(codes[0], "应用编码")
  if (!management) requireAccess(code === DSP_APPLICATION)
  return code
}

export function GET(request: Request) {
  const query = new URL(request.url).searchParams
  const view = query.get("view")
  const platform = query.get("platform") === "app" ? "app" : "web"
  const publicView = ["access", "management-access", "catalog", "inbox", "system-detail", "assessment"].includes(view ?? "")
  return reply(request, !publicView, () => {
    if (!publicView && view !== "role-policies" && view !== "feedback") {
      return withManagementApplication(applicationCode(query, true), access => {
        switch (view) {
          case "management-catalog":
            return demoCatalog()
          case "history":
            requireAccess(access.system)
            return demoHistory().filter(message => isSystemMessageKind(message.kind) || (access.manual && message.kind === "announcement"))
          case "settings":
            requireAccess(access.system)
            return messagePreviewSettings()
          case "subjects": {
            requireAccess(access.subjects || access.system || access.manual)
            const subjects = demoMessageSubjects()
            if (access.subjects) return subjects
            return subjects.map(subject => ({ ...subject, rules: [], manualDraftCount: 0 }))
          }
          case "announcements":
            requireAccess(access.manual)
            return recentAnnouncementDrafts()
          case "manual-messages":
            requireAccess(access.manual)
            return demoManualMessages()
          default:
            throw new MessageDemoError("请选择演示数据视图。")
        }
      })
    }
    applicationCode(query, false)
    const access = managementAccess()
    switch (view) {
      case "access":
        return fleetAccess(platform, field(query.get("organizationId"), "车队"), query.get("accountId") ?? undefined)
      case "management-access":
        return access
      case "role-policies":
        requireAccess(access.permissions)
        return roleSnapshot()
      case "catalog":
        return demoCatalog()
      case "feedback": {
        requireAccess(access.feedback)
        const organizationId = query.get("organizationId") ?? undefined
        return demoFeedback(organizationId, query.get("accountId") ?? undefined)
      }
      case "inbox":
        return demoInbox(scopeFor(query.get("viewer"), query.get("organizationId"), query.get("driverId"), query.get("accountId")), query.get("deviceId"), platform)
      case "system-detail":
        return systemMessageDetails(field(query.get("organizationId"), "车队"), field(query.get("messageId"), "消息"), query.get("level"), query.get("accountId") ?? undefined, platform)
      case "assessment": {
        const includeDrivers = query.get("level") === "drivers"
        const assessment = openAssessment(field(query.get("organizationId"), "车队"), field(query.get("messageId"), "消息"), includeDrivers)
        return includeDrivers ? assessment : assessment.summary
      }
      default:
        throw new MessageDemoError("请选择演示数据视图。")
    }
  })
}

function parseInput(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new MessageDemoError("提交的演示数据格式有误。")
  }
  return input as Record<string, unknown>
}

function announcementImage(value: unknown) {
  if (value == null || value === "") return undefined
  if (typeof value !== "string" || value.length > 4 * Math.ceil(ANNOUNCEMENT_IMAGE_MAX_BYTES / 3) + 32) {
    throw new MessageDemoError("图片大小不得超过 2 MB。")
  }
  if (/^\/assets\/fleet-reminder\/(parcels|siren)\.png$/.test(value)) return value
  if (value.length <= 600 && URL.canParse(value) && new URL(value).protocol === "https:") return value
  const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value)
  if (match) {
    const [, type, encoded] = match
    const bytes = Buffer.from(encoded, "base64")
    const valid = type === "png" ? bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
      : type === "jpeg" ? bytes.subarray(0, 3).toString("hex") === "ffd8ff"
        : bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP"
    if (valid && bytes.length <= ANNOUNCEMENT_IMAGE_MAX_BYTES && bytes.toString("base64") === encoded) return value
  }
  throw new MessageDemoError("请使用不超过 2 MB 的 PNG、JPEG 或 WebP 图片。")
}

function readAnnouncementDocument(value: unknown): AnnouncementDocument {
  const blocks = ["paragraph", "heading", "bulletList", "orderedList", "image"]
  let nodes = 0
  const invalid = () => new MessageDemoError("消息内容格式有误。")

  function readMarks(value: unknown): AnnouncementMark[] {
    if (value == null) return []
    if (!Array.isArray(value) || value.length > 5) throw invalid()
    const marks: AnnouncementMark[] = []
    for (const entry of value) {
      const { type, attrs } = parseInput(entry)
      if (marks.some((mark) => mark.type === type)) throw invalid()
      if (type === "bold" || type === "italic" || type === "underline") {
        marks.push({ type })
      } else if (type === "link") {
        const href = announcementLink(parseInput(attrs).href)
        if (!href) throw new MessageDemoError("请输入有效的 HTTP 或 HTTPS 链接。")
        marks.push({ type, attrs: { href } })
      } else if (type === "textStyle") {
        const color = parseInput(attrs).color
        if (color == null) continue
        if (!isAnnouncementTextColor(color)) throw invalid()
        marks.push({ type, attrs: { color } })
      } else {
        throw invalid()
      }
    }
    return marks
  }

  function readChildren(value: unknown, allowed: string[], depth: number): AnnouncementNode[] {
    if (!Array.isArray(value)) throw invalid()
    return value.map((item) => {
      if (++nodes > 240 || depth > 12) throw invalid()
      const node = parseInput(item)
      if (typeof node.type !== "string" || !allowed.includes(node.type)) throw invalid()
      switch (node.type) {
        case "text": {
          if (typeof node.text !== "string" || !node.text) throw invalid()
          const marks = readMarks(node.marks)
          return { type: "text", text: node.text, ...(marks.length ? { marks } : {}) }
        }
        case "hardBreak":
          return { type: "hardBreak" }
        case "image": {
          const src = announcementImage(parseInput(node.attrs).src)
          if (!src) throw invalid()
          return { type: "image", attrs: { src } }
        }
        case "paragraph":
          return { type: "paragraph", content: readChildren(node.content ?? [], ["text", "hardBreak"], depth + 1) }
        case "heading":
          if (parseInput(node.attrs).level !== 2) throw invalid()
          return { type: "heading", attrs: { level: 2 }, content: readChildren(node.content ?? [], ["text", "hardBreak"], depth + 1) }
        case "bulletList":
        case "orderedList": {
          const content = readChildren(node.content, ["listItem"], depth + 1)
          if (!content.length) throw invalid()
          if (node.type === "bulletList") return { type: "bulletList", content }
          const start = node.attrs == null ? 1 : parseInput(node.attrs).start
          if (start !== undefined && (typeof start !== "number" || !Number.isSafeInteger(start) || start < 1)) throw invalid()
          return { type: "orderedList", content, attrs: { start: start ?? 1 } }
        }
        case "listItem": {
          const content = readChildren(node.content, blocks, depth + 1)
          if (content[0]?.type !== "paragraph") throw invalid()
          return { type: "listItem", content }
        }
        default:
          throw invalid()
      }
    })
  }

  const root = parseInput(value)
  if (root.type !== "doc") throw invalid()
  return { type: "doc", content: readChildren(root.content, blocks, 1) }
}

function readAnnouncementVersion(input: Record<string, unknown>, partial = false, prefix = ""): AnnouncementVersion {
  const text = (value: unknown, label: string, limit: number) =>
    partial && (value == null || (typeof value === "string" && !value.trim())) ? "" : field(value, prefix + label, limit)
  const title = text(input.title, "消息标题", MESSAGE_TITLE_MAX_LENGTH)
  if (input.richText !== undefined) {
    const richText = trimAnnouncementDocument(readAnnouncementDocument(input.richText))
    const { body, format } = summarizeAnnouncement(richText)
    if (!format && !partial) throw new MessageDemoError(`请填写${prefix}消息内容或插入图片。`)
    if (body.length > MESSAGE_BODY_MAX_LENGTH) {
      throw new MessageDemoError(`${prefix}消息内容最多允许 ${MESSAGE_BODY_MAX_LENGTH} 个字符。`)
    }
    return { title, body, format, richText, image: undefined }
  }
  const { format: requestedFormat } = input
  if (requestedFormat !== undefined && requestedFormat !== "text" && requestedFormat !== "image-text" && requestedFormat !== "image") {
    throw new MessageDemoError("请选择有效的内容形式。")
  }
  const format = announcementFormat({ format: requestedFormat, image: typeof input.image === "string" ? input.image : undefined, body: typeof input.body === "string" ? input.body.trim() : "" })
  const image = format !== "text" ? announcementImage(input.image) : undefined
  if (format !== "text" && !image) throw new MessageDemoError("请上传消息配图。")
  return { title, body: format === "image" ? "" : text(input.body, "消息内容", MESSAGE_BODY_MAX_LENGTH), image, format, richText: undefined }
}

function announcementContent(input: Record<string, unknown>, draft = false): AnnouncementContent {
  if (input.translations === undefined) return { ...readAnnouncementVersion(input), translations: undefined }
  const source = parseInput(input.translations)
  const translations: AnnouncementTranslations = {}
  for (const language of announcementLocales) {
    const value = source[language]
    if (value === undefined) continue
    const version = readAnnouncementVersion(parseInput(value), true, announcementLanguageLabels[language] + " ")
    if (version.title || version.body || version.image || version.format === "image") translations[language] = version
  }
  const versions = Object.values(translations)
  const display = versions.find((version) => version.title) ?? versions[0]
  if (!display) throw new MessageDemoError(draft ? "请至少填写一种语言的标题或正文。" : "请填写中英西三语的标题和正文。")
  return { title: display.title, body: display.body, format: display.format, image: undefined, richText: undefined, translations }
}

function announcementFields(input: Record<string, unknown>, draft = false): AnnouncementContent & AnnouncementAudience {
  const list = (value: unknown, label: string) => {
    if (value === undefined) return undefined
    if (!Array.isArray(value) || !value.length || value.length > 100) throw new MessageDemoError(`请选择${label}。`)
    return value.map((item) => field(item, label))
  }
  const targetScope = input.targetScope ?? "selected"
  if (targetScope !== "all" && targetScope !== "selected") throw new MessageDemoError("请选择有效的发送范围。")
  const organizationIds = targetScope === "selected" ? list(input.organizationIds, "目标 DSP") : undefined
  const roleIds = list(input.roleIds, "目标角色")
  if (targetScope === "all" && !roleIds) throw new MessageDemoError("请选择目标角色。")
  return {
    ...announcementContent(input, draft), targetScope, organizationIds, roleIds,
    organizationId: targetScope === "selected" ? organizationIds?.[0] ?? field(input.organizationId, "目标 DSP") : undefined,
    subjectId: input.subjectId === undefined ? undefined : field(input.subjectId, "消息主体"),
    delayDuringRest: input.delayDuringRest === true,
  }
}

function updateRule(input: Record<string, unknown>) {
  const { kind, enabled, delayDuringRest, allowDriverDrill, targetScope, roleIds } = input
  const organizationIds = input.organizationIds ?? (targetScope === "all" ? [] : undefined)
  if (!isSystemMessageKind(kind)) throw new MessageDemoError("场景未注册。",404)
  const allowed=["action","kind","scene","subjectId","enabled","delayDuringRest","allowDriverDrill","targetScope","roleIds","organizationIds","description","translations","metricNames"]
  if(Object.keys(input).some(k=>!allowed.includes(k)))throw new MessageDemoError("不能通过后台变更业务系统注册的定义。")
  if (typeof enabled !== "boolean" || typeof delayDuringRest !== "boolean" || typeof allowDriverDrill !== "boolean" || !Array.isArray(organizationIds)) {
    throw new MessageDemoError("系统消息配置格式有误。")
  }
  if (targetScope !== undefined && targetScope !== "all" && targetScope !== "selected") throw new MessageDemoError("请选择有效的发送范围。")
  if (roleIds !== undefined && !Array.isArray(roleIds)) throw new MessageDemoError("请选择有效的目标角色。")
  const description = input.description
  if (description !== undefined && typeof description !== "string") throw new MessageDemoError("请填写文本形式的推送场景描述。")

  const template = (value: Record<string, unknown>, language?: keyof typeof announcementLanguageLabels) => {
    const prefix = language ? `${announcementLanguageLabels[language]} ` : ""
    return {
      title: field(value.title, `${prefix}消息标题`, MESSAGE_TITLE_MAX_LENGTH),
      body: field(value.body, `${prefix}消息正文`, MESSAGE_BODY_MAX_LENGTH),
    }
  }
  const localized = input.translations === undefined ? undefined : parseInput(input.translations)
  const translations = localized && {
    zh: template(parseInput(localized.zh), "zh"),
    en: template(parseInput(localized.en), "en"),
    es: template(parseInput(localized.es), "es"),
  }
  return saveMessageRule(kind as SystemMessageKind, {
    enabled, delayDuringRest, allowDriverDrill, targetScope,
    subjectId: field(input.subjectId, "消息主体"),
    organizationIds: organizationIds.map((item) => field(item, "车队")),
    ...(translations?.zh ?? template(input)), translations, metricNames: input.metricNames,
    ...(roleIds !== undefined && { roleIds: roleIds.map((id) => field(id, "目标角色")) }),
    ...(description !== undefined && { description: description.trim() }),
  }, input.scene)
}

function saveSubject(input: Record<string, unknown>) {
  const names = parseInput(input.names)
  const id = input.id === undefined ? undefined : field(input.id, "消息主体")
  if (!id && typeof input.enabled !== "boolean") throw new MessageDemoError("请选择消息主体状态。")
  return saveMessageSubject({
    names: {
      zh: field(names.zh, "中文名称", 64),
      en: field(names.en, "英文名称", 64),
      es: field(names.es, "西班牙文名称", 64),
    },
    avatar: input.avatar,
  }, id, input.enabled === true)
}

export async function POST(request: Request) {
  const input: unknown = await request.json().catch(() => null)
  const action = input && typeof input === "object" && "action" in input ? input.action : null
  const publicAction = typeof action === "string" && ["read", "read-all", "set-subject-muted", "register-phone-language", "feedback"].includes(action)
  return reply(request, !publicAction, () => {
    const body = parseInput(input)
    const query = new URL(request.url).searchParams
    if ("appCode" in body) throw new MessageDemoError("应用编码仅可由请求参数指定。")
    if (!publicAction && action !== "save-role-policies" && action !== "reset-feedback" && action !== "export-feedback") {
      return withManagementApplication(applicationCode(query, true), access => {
        switch (body.action) {
          case "simulate-system-message": {
            requireAccess(access.system)
            const scenario = body.kind
            if (!isSystemMessageKind(scenario)) throw new MessageDemoError("找不到该模拟场景。", 404)
            const occurrence = body.occurrence === undefined ? undefined : field(body.occurrence, "演示事件编号", 36)
            if (occurrence && !/^[a-f0-9-]{36}$/.test(occurrence)) throw new MessageDemoError("演示事件编号格式有误。")
            return publishSystemDemo(scenario, field(body.organizationId, "车队"), body.simulateRest === true, occurrence,body.event)
          }
          case "simulate-phone-reminder": {
            requireAccess(access.system)
            const id = field(body.messageId, "消息")
            if (!access.manual) requireAccess(demoHistory().some(message => message.id === id && isSystemMessageKind(message.kind)))
            return simulatePhoneReminder(id)
          }
          case "export-announcement-receipts":
            requireAccess(access.manual)
            return exportAnnouncementReceipts(access.name, field(body.id, "人工消息"), field(body.timeZone, "时区"))
          case "publish-announcement":
            requireAccess(access.manual)
            return publishAnnouncement(announcementFields(body), body.simulateRest === true)
          case "save-announcement":
            requireAccess(access.manual)
            return saveAnnouncementDraft(announcementFields(body, true), body.id === undefined ? undefined : field(body.id, "公告"))
          case "publish-announcement-draft":
            requireAccess(access.manual)
            return publishAnnouncementDraft(field(body.id, "人工消息"), body.simulateRest === true,
              body.updatedAt === undefined ? undefined : field(body.updatedAt, "草稿更新时间"))
          case "delete-announcement-draft":
            requireAccess(access.manual)
            return deleteAnnouncementDraft(field(body.id, "人工消息"), field(body.updatedAt, "草稿更新时间"))
          case "update-announcement":
            requireAccess(access.manual)
            if (typeof body.revision !== "number" || !Number.isSafeInteger(body.revision)) throw new MessageDemoError("消息版本无效。")
            return updateAnnouncement(field(body.id, "人工消息"), announcementContent(body), body.revision)
          case "withdraw-announcement":
            requireAccess(access.manual)
            return withdrawAnnouncement(field(body.id, "人工消息"))
          case "save-system-rule":
            requireAccess(access.system)
            return updateRule(body)
          case "save-message-subject":
            requireAccess(access.subjects)
            return saveSubject(body)
          case "set-message-subject-enabled":
            requireAccess(access.subjects)
            if (typeof body.enabled !== "boolean") throw new MessageDemoError("请选择消息主体状态。")
            return setMessageSubjectEnabled(field(body.id, "消息主体"), body.enabled)
          case "reorder-message-subjects":
            requireAccess(access.subjects)
            if (!Array.isArray(body.orderedIds) || body.orderedIds.some((id) => typeof id !== "string")) {
              throw new MessageDemoError("消息主体排序格式有误。")
            }
            return reorderMessageSubjects(body.orderedIds)
          case "seed-inbox":
            requireAccess(access.system)
            return seedMessageInbox(field(body.organizationId, "车队"))
          case "reset":
            requireAccess(access.system && access.manual && access.subjects)
            resetMessageDemo()
            return { reset: true }
          default:
            throw new MessageDemoError("未知的演示操作。")
        }
      })
    }
    applicationCode(query, false)
    const access = managementAccess()
    const platform = query.get("platform") === "app" ? "app" : "web"
    if (publicAction && body.viewer !== "driver") {
      const permissions = fleetAccess(platform, field(body.organizationId, "车队"),
        body.accountId == null ? undefined : field(body.accountId, "演示账号"))
      if (action === "feedback") {
        requireAccess(permissions.assistant && (body.source == null || body.source === (platform === "app" ? "App" : "Web")))
      } else {
        requireAccess(permissions.messages)
        if (action === "set-subject-muted" || action === "register-phone-language") requireAccess(platform === "app")
      }
    } else if (publicAction) {
      requireAccess(action === "read" || action === "read-all")
    }
    switch (body.action) {
      case "save-role-policies":
        requireAccess(access.permissions)
        return saveRoleSnapshot(body.policies, body.version)
      case "reset-feedback":
        requireAccess(access.feedback && access.permissions)
        resetFeedbackDemo()
        return { reset: true }
      case "register-phone-language":
        return registerPhoneLanguage(scopeFor(body.viewer, body.organizationId, body.driverId, body.accountId),
          field(body.deviceId, "模拟设备", 36), body.language, body.reportedAt)
      case "set-subject-muted":
        if (typeof body.muted !== "boolean") throw new MessageDemoError("请选择消息免打扰状态。")
        return setSubjectMuted(scopeFor(body.viewer, body.organizationId, body.driverId, body.accountId),
          field(body.subjectId, "消息主体"), body.muted)
      case "read-all":
        return markInboxRead(scopeFor(body.viewer, body.organizationId, body.driverId, body.accountId), platform)
      case "read":
        return markMessageRead(scopeFor(body.viewer, body.organizationId, body.driverId, body.accountId),
          field(body.messageId, "消息"), typeof body.revision === "number" ? body.revision : undefined, platform)
      case "export-feedback":
        requireAccess(access.exportFeedback)
        if (!mockSession.permissions.includes("download_file")) throw new MessageDemoError("没有导出反馈的权限。", 403)
        return exportFeedback(body)
      case "feedback":
        return submitFeedback(
          field(body.organizationId, "车队"), field(body.question, "反馈内容", 600),
          body.accountId == null ? undefined : field(body.accountId, "演示账号"),
          body.source === "App" || body.source === "Web" ? {
            source: body.source,
            id: field(body.id, "对话标识"), answer: field(body.answer, "助手回答", 3000),
            sentAt: field(body.sentAt, "发送时间"),
          } : undefined,
        )
      default:
        throw new MessageDemoError("未知的演示操作。")
    }
  })
}
