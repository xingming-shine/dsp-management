import { DSP_APPLICATION } from "./message-applications"
import type { DemoCatalog } from "./demo-types"
import type { FeedbackQuery } from "./feedback"

export const MESSAGE_DEMO_URL = "/api/demo/message-center"
export const MESSAGE_DEMO_UPDATED = "dsp-message-demo-updated"

export const ADMIN_SESSION_EXPIRED = "dsp-message-admin-expired"

function checkSession(response: Response) {
  if (response.status === 401) window.dispatchEvent(new Event(ADMIN_SESSION_EXPIRED))
}

export async function downloadFeedback(query: FeedbackQuery, timeZone: string, userId?: string) {
  return downloadWorkbook(MESSAGE_DEMO_URL, { action: "export-feedback", query, timeZone, userId }, "X-Feedback-Count")
}

export function downloadAnnouncementReceipts(appCode: string, id: string, timeZone: string) {
  return downloadWorkbook(MESSAGE_DEMO_URL + "?" + new URLSearchParams({ appCode }),
    { action: "export-announcement-receipts", id, timeZone }, "X-Recipient-Count")
}

async function downloadWorkbook(url: string, body: Record<string, unknown>, countHeader: string) {
  const response = await fetch(url, {
    method: "POST",
    signal: AbortSignal.timeout(60_000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
  checkSession(response)
  if (!response.ok) {
    const result = await response.json().catch(() => null)
    throw new Error(result?.error || "导出失败，请重试")
  }
  const name = response.headers.get("Content-Disposition")?.split("filename*=UTF-8''")[1]
  const count = Number(response.headers.get(countHeader))
  if (!name || !count) throw new Error("导出失败，请重试")
  const link = document.createElement("a")
  link.download = decodeURIComponent(name)
  link.href = URL.createObjectURL(await response.blob())
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 30_000)
  return count
}

export function fleetName(catalog: DemoCatalog, id: string) {
  return catalog.fleets.find((fleet) => fleet.id === id)?.name ?? id
}

export function inboxLink(id: string) {
  return `/message-center?${new URLSearchParams({ org: id })}`
}

export async function demoRequest<T>(query: Record<string, string>, body?: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`${MESSAGE_DEMO_URL}?${new URLSearchParams({ appCode: DSP_APPLICATION, ...query })}`, {
    cache: "no-store",
    signal,
    ...(body && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  })
  checkSession(response)
  const result = await response.json()
  if (!response.ok) throw new Error(result.error ?? "消息中心演示服务暂时不可用。")
  return result as T
}

export async function runDemoAction<T = unknown>(body: Record<string, unknown>, appCode = DSP_APPLICATION) {
  const result = await demoRequest<T>({ appCode }, body)
  window.dispatchEvent(new Event(MESSAGE_DEMO_UPDATED))
  return result
}
