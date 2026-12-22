import writeExcelFile, { type Row } from "write-excel-file/universal-single-thread"
import { formatDateTime } from "@/lib/date-time"
import { demoCatalog, demoFeedback, MessageDemoError, recordFeedbackExport } from "./demo-service"
import { feedbackCutoff, feedbackDay, filterFeedback, type FeedbackQuery } from "./feedback"

function exportQuery(value: unknown): FeedbackQuery {
  if (!value || typeof value !== "object") throw new MessageDemoError("请提供反馈查询条件。")
  const { user, keyword, fleets, range } = value as Partial<FeedbackQuery>
  if (typeof user !== "string" || typeof keyword !== "string" ||
      !Array.isArray(fleets) || fleets.some(id => typeof id !== "string")) {
    throw new MessageDemoError("反馈查询条件无效。")
  }
  if (range !== undefined) {
    const valid = (day: string) => typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) &&
      Number.isFinite(Date.parse(day)) && new Date(day).toISOString().startsWith(day)
    if (!range || !valid(range.start) || !valid(range.end) || range.start > range.end) {
      throw new MessageDemoError("请选择有效的反馈时间范围。")
    }
  }
  return { user: user.trim(), keyword: keyword.trim(), fleets, range }
}

export async function exportFeedback(body: Record<string, unknown>) {
  const { userId, timeZone } = body
  if (userId !== undefined && (typeof userId !== "string" || !userId.trim())) {
    throw new MessageDemoError("请选择需要导出的用户。")
  }
  if (typeof timeZone !== "string") throw new MessageDemoError("请提供时区。")
  try {
    new Intl.DateTimeFormat("en-US", { timeZone })
  } catch {
    throw new MessageDemoError("时区无效。")
  }
  const query = exportQuery(body.query)
  const now = new Date()
  const first = feedbackDay(feedbackCutoff(now), timeZone)
  const last = feedbackDay(now, timeZone)
  const start = query.range && query.range.start > first ? query.range.start : first
  const end = query.range && query.range.end < last ? query.range.end : last
  // Resolve the user's authorized feedback again on the server, never from client-supplied rows.
  const entries = demoFeedback().filter(entry => userId === undefined || entry.userId === userId)
  const rows = filterFeedback(entries, query, timeZone)
  if (!rows.length) throw new MessageDemoError("没有可导出的反馈。", 404)

  const fleets = new Map(demoCatalog().fleets.map(fleet => [fleet.id, fleet.name]))
  const headers = ["反馈 ID", "用户 ID", "用户姓名", "DSP 车队", "反馈来源", `反馈时间（${timeZone}）`,
    "反馈内容", "Agent 回复内容", "回复状态", `回复时间（${timeZone}）`, "回复耗时（秒）"]
  const sheet: Row[] = [headers.map(value => ({ value, fontWeight: "bold", backgroundColor: "#E8EFF7" }))]
  // Excel timestamps have no timezone. Store the same local clock reading as the list.
  const timestamp = (iso: string) => {
    const local = formatDateTime(iso, { timeZone, dateFormat: "yyyy/MM/dd HH:mm:ss" })
    return { value: new Date(local.replaceAll("/", "-").replace(" ", "T") + "Z"), format: "mm/dd/yyyy hh:mm:ss" }
  }
  for (const entry of rows) {
    const answered = entry.answer !== null
    sheet.push([
      entry.id, entry.userId, entry.userName, fleets.get(entry.organizationId) ?? entry.organizationId,
      entry.source, timestamp(entry.createdAt), { type: String, value: entry.question, wrap: true },
      entry.answer === null ? null : { type: String, value: entry.answer, wrap: true },
      answered ? "回复成功" : "回复失败", answered ? timestamp(entry.answeredAt) : null,
      answered ? (Date.parse(entry.answeredAt) - Date.parse(entry.createdAt)) / 1000 : null,
    ])
  }

  const file = await writeExcelFile(sheet, {
    sheet: "用户反馈明细", stickyRowsCount: 1,
    autoFilter: { from: { row: 1, column: 1 }, to: { row: sheet.length, column: headers.length } },
    columns: [42, 16, 22, 16, 14, 39, 55, 65, 15, 39, 20].map(width => ({ width })),
  }).toArrayBuffer()
  const person = userId ? `${rows[0].userName}_${userId}_`.replace(/[\\/:*?"<>|]/g, "_") : ""
  const name = `用户反馈明细_${person}${start.replaceAll("-", "")}-${end.replaceAll("-", "")}.xlsx`
  recordFeedbackExport({ userId, timeZone, query: { ...query, range: { start, end } }, count: rows.length })
  return new Response(file, { headers: {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
    "X-Feedback-Count": String(rows.length),
  } })
}
