import { announcementLocales, type AnnouncementContent, type AnnouncementDocument, type AnnouncementFormat, type AnnouncementLocale, type AnnouncementNode, type AnnouncementTranslations, type AnnouncementVersion } from "./demo-types"

export const announcementLanguageLabels: Record<AnnouncementLocale, string> = { zh: "中文", en: "English", es: "Español" }

export function announcementVersions(content?: AnnouncementContent): AnnouncementTranslations {
  if (!content) return {}
  if (content.translations) return content.translations
  const { title, body, image, richText, format } = content
  return { zh: { title, body, image, richText, format } }
}

export function announcementVersionComplete(version?: AnnouncementVersion) {
  return Boolean(version?.title.trim() && (version.body.trim() || version.image || version.format === "image"))
}

export function firstIncompleteAnnouncementLanguage(content: AnnouncementContent) {
  const translations = announcementVersions(content)
  return announcementLocales.find((language) => !announcementVersionComplete(translations[language]))
}

export function localizedAnnouncement(content: AnnouncementContent, language: AnnouncementLocale): AnnouncementVersion {
  return content.translations?.[language] ?? content
}

export const announcementTextColors = [
  { name: "默认", value: null },
  { name: "灰色", value: "var(--announcement-gray)" },
  { name: "红色", value: "var(--announcement-red)" },
  { name: "橙色", value: "var(--announcement-orange)" },
  { name: "蓝色", value: "var(--announcement-blue)" },
  { name: "绿色", value: "var(--announcement-green)" },
] as const

export function isAnnouncementTextColor(value: unknown): value is string {
  return typeof value === "string" && announcementTextColors.some((color) => color.value === value)
}

export function announcementLink(value: unknown) {
  if (typeof value !== "string" || value.length > 2048) return undefined
  const href = value.trim()
  if (!/^https?:\/\//i.test(href) || !URL.canParse(href)) return undefined
  return href
}

export function announcementDocument(content?: Pick<AnnouncementContent, "body" | "image" | "richText">): AnnouncementDocument {
  if (content?.richText?.content.length) return content.richText
  if (content?.richText) return { type: "doc", content: [{ type: "paragraph" }] }
  const nodes: AnnouncementNode[] = []
  if (content?.body) {
    for (const line of content.body.split("\n")) {
      nodes.push({ type: "paragraph", content: line ? [{ type: "text", text: line }] : [] })
    }
  }
  if (content?.image) nodes.push({ type: "image", attrs: { src: content.image } })
  return { type: "doc", content: nodes.length ? nodes : [{ type: "paragraph" }] }
}

export function trimAnnouncementDocument(document: AnnouncementDocument): AnnouncementDocument {
  const hasContent = (node: AnnouncementNode) => (node.type !== "paragraph" && node.type !== "heading") ||
    node.content?.some((child) => child.type === "text" && Boolean(child.text.trim()))
  const first = document.content.findIndex(hasContent)
  const last = document.content.findLastIndex(hasContent)
  return { type: "doc", content: first < 0 ? [] : document.content.slice(first, last + 1) }
}

export function summarizeAnnouncement(document: AnnouncementDocument) {
  let hasImage = false

  function nodeText(node: AnnouncementNode): string {
    if (node.type === "text") return node.text
    if (node.type === "hardBreak") return "\n"
    if (node.type === "image") {
      hasImage = true
      return ""
    }
    return (node.content ?? []).map(nodeText).join(node.type === "paragraph" || node.type === "heading" ? "" : "\n")
  }

  const body = document.content.map(nodeText).join("\n").trim()
  const format: AnnouncementFormat | undefined = hasImage ? body ? "image-text" : "image" : body ? "text" : undefined
  return { body, format }
}
