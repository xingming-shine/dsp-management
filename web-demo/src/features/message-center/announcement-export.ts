import writeExcelFile, { type Row } from "write-excel-file/universal-single-thread"
import { formatDateTime } from "@/lib/date-time"
import { announcementReceipts, MessageDemoError } from "./demo-service"

function worksheet(sheet: string, headers: string[], widths: number[], rows: Row[]) {
  const header: Row = headers.map(value => ({ value, fontWeight: "bold", backgroundColor: "#E8EFF7" }))
  return {
    sheet, data: [header, ...rows], stickyRowsCount: 1,
    columns: widths.map(width => ({ width })),
    autoFilter: { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: headers.length } },
  }
}

export async function exportAnnouncementReceipts(application: string, id: string, timeZone: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone })
  } catch {
    throw new MessageDemoError("时区无效。")
  }
  const data = announcementReceipts(id)
  const count = data.rows.length
  const read = data.rows.filter(row => row.readAt !== null).length
  // Excel dates are timezone-less. Use the same wall clock as the management drawer.
  function timestamp(iso: string) {
    const local = formatDateTime(iso, { timeZone, dateFormat: "yyyy/MM/dd HH:mm:ss" })
    return { value: new Date(local.replaceAll("/", "-").replace(" ", "T") + "Z"), format: "mm/dd/yyyy hh:mm:ss" }
  }
  const published = timestamp(data.createdAt)
  const summary = worksheet("消息概览", [
    "接入应用", "消息编号", "消息主体", "消息标题", "发布时间", "消息状态",
    "推送人数", "已读人数", "未读人数", "已读率", "数据统计时间",
  ], [18, 42, 24, 48, 24, 14, 14, 14, 14, 14, 24], [[
    application, id, data.subject, { type: String, value: data.title, wrap: true }, published, data.status,
    count, read, count - read, { value: read / count, format: "0.00%" }, timestamp(data.countedAt),
  ]])
  const platforms = { web: "Web", app: "App" }
  const details = worksheet("收件明细", [
    "用户 ID", "用户姓名", "DSP ID", "所属 DSP", "角色", "收件时间", "阅读状态", "首次已读时间", "首次已读终端",
  ], [20, 24, 36, 40, 34, 24, 14, 24, 18], data.rows.map((row): Row => [
    { type: String, value: row.accountId }, { type: String, value: row.name },
    { type: String, value: row.fleets.map(fleet => fleet.id).join("、"), wrap: true },
    { type: String, value: row.fleets.map(fleet => fleet.name).join("、"), wrap: true },
    { type: String, value: row.roles.join("、") || "未知", wrap: true },
    published, row.readAt ? "已读" : "未读", row.readAt ? timestamp(row.readAt) : null,
    row.readAt ? (row.firstReadPlatform ? platforms[row.firstReadPlatform] : "未知") : null,
  ]))
  const file = await writeExcelFile([summary, details]).toArrayBuffer()
  const stamp = formatDateTime(data.countedAt, { timeZone, dateFormat: "yyyy/MM/dd HH:mm:ss" }).replace(/\D/g, "")
  const name = encodeURIComponent(`收件明细_${id}_${stamp}.xlsx`)
  return new Response(file, { headers: {
    "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition": `attachment; filename*=UTF-8''${name}`,
    "X-Recipient-Count": String(count),
    "Cache-Control": "private, no-store",
  } })
}
