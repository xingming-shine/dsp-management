import { timingSafeEqual } from "node:crypto"
import { ANNOUNCEMENT_BODY_MAX_LENGTH, ANNOUNCEMENT_IMAGE_MAX_BYTES, ANNOUNCEMENT_TITLE_MAX_LENGTH, MESSAGE_DEMO_ENABLED, SYSTEM_MESSAGE_BODY_MAX_LENGTH, SYSTEM_MESSAGE_TITLE_MAX_LENGTH, announcementFormat, announcementLocales, systemDemoKinds, type AnnouncementAudience, type AnnouncementContent, type AnnouncementDocument, type AnnouncementMark, type AnnouncementNode, type AnnouncementTranslations, type AnnouncementVersion, type DemoInboxScope } from "@/features/message-center/demo-types"
import { announcementLanguageLabels, announcementLink, isAnnouncementTextColor, summarizeAnnouncement, trimAnnouncementDocument } from "@/features/message-center/announcement-content"
import {
  announcementDrafts,
  deleteAnnouncementDraft,
  demoCatalog,
  demoFeedback,
  demoHistory,
  demoInbox,
  demoManualMessages,
  demoMessageSettings,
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

function authorizeManagement(request: Request) {
  if (!mockSession.isSystemAdmin) throw new MessageDemoError("请使用总部超级管理员身份。", 403)
  const password = process.env.DSP_MESSAGE_ADMIN_PASSWORD
  if (!password) {
    if (process.env.NODE_ENV === "production") throw new MessageDemoError("消息管理尚未配置访问密码。", 503)
    return
  }
  const expected = Buffer.from("Basic " + Buffer.from("admin:" + password).toString("base64"))
  const supplied = Buffer.from(request.headers.get("authorization") ?? "")
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    throw new MessageDemoError("请使用消息管理演示账号登录。", 401)
  }
}

async function reply(request: Request, managed: boolean, operation: () => unknown) {
  const headers = headersFor(request)
  try {
    authorizeDemo(request)
    if (managed) authorizeManagement(request)
    const result = await withMessageStore(operation)
    if (result instanceof Response) {
      headers.forEach((value, key) => result.headers.set(key, value))
      return result
    }
    return Response.json(result, { headers })
  } catch (error) {
    if (!(error instanceof MessageDemoError)) throw error
    if (error.status === 401) headers.set("WWW-Authenticate", 'Basic realm="DSP Message Admin", charset="UTF-8"')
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

export function GET(request: Request) {
  const query = new URL(request.url).searchParams
  const view = query.get("view")
  const publicView = ["catalog", "inbox", "system-detail", "assessment"].includes(view ?? "")
  return reply(request, !publicView, () => {
    switch (view) {
      case "catalog":
        return demoCatalog()
      case "history":
        return demoHistory()
      case "settings":
        return demoMessageSettings()
      case "subjects":
        return demoMessageSubjects()
      case "announcements":
        return announcementDrafts()
      case "manual-messages":
        return demoManualMessages()
      case "feedback": {
        const organizationId = query.get("organizationId") ?? undefined
        return demoFeedback(organizationId, query.get("accountId") ?? undefined)
      }
      case "inbox":
        return demoInbox(scopeFor(query.get("viewer"), query.get("organizationId"), query.get("driverId"), query.get("accountId")))
      case "system-detail":
        return systemMessageDetails(field(query.get("organizationId"), "车队"), field(query.get("messageId"), "消息"), query.get("level"), query.get("accountId") ?? undefined)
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
  const title = text(input.title, "消息标题", ANNOUNCEMENT_TITLE_MAX_LENGTH)
  if (input.richText !== undefined) {
    const richText = trimAnnouncementDocument(readAnnouncementDocument(input.richText))
    const { body, format } = summarizeAnnouncement(richText)
    if (!format && !partial) throw new MessageDemoError(`请填写${prefix}消息内容或插入图片。`)
    if (body.length > ANNOUNCEMENT_BODY_MAX_LENGTH) {
      throw new MessageDemoError(`${prefix}消息内容最多允许 ${ANNOUNCEMENT_BODY_MAX_LENGTH} 个字符。`)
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
  return { title, body: format === "image" ? "" : text(input.body, "消息内容", ANNOUNCEMENT_BODY_MAX_LENGTH), image, format, richText: undefined }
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
  if (!isSystemMessageKind(kind)) throw new MessageDemoError("系统消息类型未登记。", 404)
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
      title: field(value.title, `${prefix}消息标题`, SYSTEM_MESSAGE_TITLE_MAX_LENGTH),
      body: field(value.body, `${prefix}消息正文`, SYSTEM_MESSAGE_BODY_MAX_LENGTH),
    }
  }
  const localized = input.translations === undefined ? undefined : parseInput(input.translations)
  const translations = localized && {
    zh: template(parseInput(localized.zh), "zh"),
    en: template(parseInput(localized.en), "en"),
    es: template(parseInput(localized.es), "es"),
  }
  return saveMessageRule(kind, {
    enabled, delayDuringRest, allowDriverDrill, targetScope,
    subjectId: field(input.subjectId, "消息主体"),
    organizationIds: organizationIds.map((item) => field(item, "车队")),
    ...(translations?.zh ?? template(input)), translations,
    ...(roleIds !== undefined && { roleIds: roleIds.map((id) => field(id, "目标角色")) }),
    ...(description !== undefined && { description: description.trim() }),
  })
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
  const publicAction = typeof action === "string" && ["read", "read-all", "set-subject-muted", "feedback"].includes(action)
  return reply(request, !publicAction, () => {
    const body = parseInput(input)
    switch (body.action) {
      case "simulate-system-message": {
        const scenario = systemDemoKinds.find((kind) => kind === body.kind)
        if (!scenario) throw new MessageDemoError("找不到该模拟场景。", 404)
        const occurrence = body.occurrence === undefined ? undefined : field(body.occurrence, "演示事件编号", 36)
        if (occurrence && !/^[a-f0-9-]{36}$/.test(occurrence)) throw new MessageDemoError("演示事件编号格式有误。")
        return publishSystemDemo(scenario, field(body.organizationId, "车队"), body.simulateRest === true, occurrence)
      }
      case "simulate-phone-reminder":
        return simulatePhoneReminder(field(body.messageId, "消息"))
      case "publish-announcement":
        return publishAnnouncement(announcementFields(body), body.simulateRest === true)
      case "save-announcement":
        return saveAnnouncementDraft(announcementFields(body, true), body.id === undefined ? undefined : field(body.id, "公告"))
      case "publish-announcement-draft":
        return publishAnnouncementDraft(field(body.id, "人工消息"), body.simulateRest === true,
          body.updatedAt === undefined ? undefined : field(body.updatedAt, "草稿更新时间"))
      case "delete-announcement-draft":
        return deleteAnnouncementDraft(field(body.id, "人工消息"), field(body.updatedAt, "草稿更新时间"))
      case "update-announcement":
        if (typeof body.revision !== "number" || !Number.isSafeInteger(body.revision)) throw new MessageDemoError("消息版本无效。")
        return updateAnnouncement(field(body.id, "人工消息"), announcementContent(body), body.revision)
      case "withdraw-announcement":
        return withdrawAnnouncement(field(body.id, "人工消息"))
      case "save-system-rule":
        return updateRule(body)
      case "save-message-subject":
        return saveSubject(body)
      case "set-message-subject-enabled":
        if (typeof body.enabled !== "boolean") throw new MessageDemoError("请选择消息主体状态。")
        return setMessageSubjectEnabled(field(body.id, "消息主体"), body.enabled)
      case "reorder-message-subjects":
        if (!Array.isArray(body.orderedIds) || body.orderedIds.some((id) => typeof id !== "string")) {
          throw new MessageDemoError("消息主体排序格式有误。")
        }
        return reorderMessageSubjects(body.orderedIds)
      case "seed-inbox":
        return seedMessageInbox(field(body.organizationId, "车队"))
      case "set-subject-muted":
        if (typeof body.muted !== "boolean") throw new MessageDemoError("请选择消息免打扰状态。")
        return setSubjectMuted(scopeFor(body.viewer, body.organizationId, body.driverId, body.accountId),
          field(body.subjectId, "消息主体"), body.muted)
      case "read-all":
        return markInboxRead(scopeFor(body.viewer, body.organizationId, body.driverId, body.accountId))
      case "read":
        return markMessageRead(scopeFor(body.viewer, body.organizationId, body.driverId, body.accountId),
          field(body.messageId, "消息"), typeof body.revision === "number" ? body.revision : undefined)
      case "export-feedback":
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
      case "reset":
        resetMessageDemo()
        return { reset: true }
      default:
        throw new MessageDemoError("未知的演示操作。")
    }
  })
}
