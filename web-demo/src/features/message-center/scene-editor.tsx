"use client"

import { useState } from "react"
import { CopyIcon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { SheetFooter } from "@/components/ui/sheet"
import { Separator } from "@/components/ui/separator"
import type { SystemMessageRule } from "./demo-types"
import { terminalAction, sceneRegistration, sceneOf, sceneStatus, sceneExample } from "./message-scene"

const path = "POST /api/v1/message-center/events"
export function SceneGuide({ rule, application }: { rule: SystemMessageRule; application: string }) {
  const s = sceneOf(rule)
  const [copied, setCopied] = useState("")
  const example = sceneExample(s, rule.kind)
  const request = JSON.stringify(example, null, 2)
  const registration = JSON.stringify(sceneRegistration(s), null, 2)
  const eventFields = "消息事件 · 7 个必填字段，2 个选填字段"
  const params = [
    "sourceSystem · " + s.sourceSystem,
    "sceneCode · " + s.sceneCode,
    "eventId · 事件唯一编号，重试保持不变",
    "occurredAt · RFC 3339 时间，含秒和时区（Z 或 ±HH:mm）。小数秒可省略，填写时为 1～3 位。",
    "organizationId · 单个组织编号",
    "businessId（选填）· 仅用于业务跳转。省略时隐藏依赖编号的跳转，不影响司机明细。",
    "variables · 正文变量组，每项传 code 和 value，无变量传 []",
    "metrics · 指标卡片组，每项传 code 和 value，无卡片传 []",
    s.supportDriverDetail
      ? "drivers（选填）· 每行传 driverId、driverName 和 metrics。消息中心保存发布时的快照，按当前权限展示。省略或传 [] 时无明细入口。"
      : "drivers（选填）· 本场景不支持司机明细，请省略或传 []。",
  ]
  const sections = [
    { title: "正文变量组", key: "variables", fields: s.variables },
    { title: "指标卡片组", key: "metrics", fields: s.metrics },
    { title: "司机明细指标组", key: "driverMetrics", fields: s.driverMetrics },
  ]
  const capability = "支持展开到司机 · supportDriverDetail · " + (s.supportDriverDetail ? "是" : "否")
  const groups = sections.flatMap(({ title, key, fields }) => [
    ...(key === "driverMetrics" ? [capability] : []),
    title + " · " + key + "（" + fields.length + "）",
    ...fields.map((f) => "code: " + f.code + " · " + f.name + " · " + String(f.example)),
  ])
  const response = JSON.stringify(
    {
      requestId: "REQ01",
      receiptId: "R01",
      eventId: example.eventId,
      duplicate: false,
      outcome: "PUBLISHED",
      publicationId: "PUB01",
      recipientCount: 3,
      publishedAt: new Date(Date.parse(example.occurredAt) + 1000).toISOString(),
    },
    null,
    2,
  )
  const summary = application + " · " + s.name
  const headers =
    "Content-Type: application/json\nAuthorization: Bearer <service-token>\nX-Request-Id: <request-id>（选填）"
  const notes =
    "使用已授权的服务凭证。每次提交一个组织的一次事件，应用由服务身份和场景确定。请替换示例编号、时间和业务值。跳转按接入时约定的场景规则处理，无需传入链接。按组匹配编码，每个编码只传一次。司机指标按 driverMetrics 登记的编码传 code 和 value。演示站未开放正式网关。"
  const results = [
    "HTTP 200 时检查 outcome。PUBLISHED 表示入箱，SKIPPED 时查看 reason。",
    "超时或 409 EVENT_PROCESSING 时，稍后使用原事件编号和相同请求体重试。",
    "409 EVENT_CONFLICT 表示同一事件编号对应的内容不一致。停止自动重试，核对原事件。",
    "409 REGISTRATION_CONFLICT 时核对已登记的场景定义。变更字段集合需使用新场景码。",
    "400 / 422 核对字段，403 核对授权。",
  ]
  const actions = (["app", "web"] as const).map(platform => {
    const { mode, description } = terminalAction(s, platform)
    return [platform === "web" ? "Web 端" : "App 端", mode, description].join(" · ")
  })
  const guide = [
    summary,
    "场景注册 · POST /api/v1/message-center/scenes/register",
    headers,
    ...groups,
    registration,
    "跳转说明（接入时约定）",
    ...actions,
    eventFields,
    path,
    notes,
    "请求参数",
    ...params,
    "请求示例",
    request,
    "成功回执",
    response,
    ...results,
  ].join("\n")
  async function copy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(label)
      toast.success("已复制到剪贴板")
    } catch {
      toast.error("无法访问剪贴板，请选中文字复制。")
    }
  }
  return (
    <>
      <section className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-[30px] py-[30px] text-sm">
        <div className="flex flex-wrap items-center gap-3">
          <span className="min-w-0 font-medium wrap-anywhere">{summary}</span>
          <Badge variant={rule.enabled ? "success" : "secondary"}>{sceneStatus(rule)}</Badge>
        </div>
        <div className="flex flex-col gap-1 wrap-anywhere">
          <span className="text-muted-foreground">场景注册 · POST /api/v1/message-center/scenes/register</span>
          <strong>消息事件 · {path}</strong>
        </div>
        <pre className="whitespace-pre-wrap wrap-anywhere">{headers}</pre>
        <p className="text-muted-foreground">{notes}</p>
        <section className="flex flex-col gap-2">
          <h3 className="font-medium">跳转说明</h3>
          {actions.map(text => <p key={text} className="wrap-anywhere">{text}</p>)}
        </section>
        <Separator />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-medium">场景注册</h3>
          <Button variant="outline" size="sm" onClick={() => copy("注册", registration)}>
            <CopyIcon data-icon="inline-start" />
            {copied === "注册" ? "已复制" : "复制注册 JSON"}
          </Button>
        </div>
        <p className="text-muted-foreground">
          各组按编码、名称、示例值排列。正文变量用于标题和正文，司机明细可随事件上报，由消息中心保存快照。
        </p>
        {sections.map(({ title, key, fields }) => (
          <section key={key} className="flex flex-col gap-2">
            {key === "driverMetrics" && <p className="mb-2 wrap-anywhere">{capability}</p>}
            <h4 className="font-medium wrap-anywhere">
              {title} · {key}（{fields.length}）
            </h4>
            {fields.map((f) => (
              <div key={f.code} className="grid grid-cols-3 gap-2 ps-3 wrap-anywhere">
                <code>{f.code}</code>
                <span>{f.name}</span>
                <span className="text-muted-foreground">{String(f.example)}</span>
              </div>
            ))}
          </section>
        ))}
        <details>
          <summary className="cursor-pointer font-medium">查看注册 JSON</summary>
          <pre className="mt-2 rounded-lg bg-muted p-4 text-xs whitespace-pre-wrap wrap-anywhere">
            {registration}
          </pre>
        </details>
        <Separator />
        <h3 className="font-medium">{eventFields}</h3>
        <ul className="flex flex-col gap-2">
          {params.map((p) => (
            <li className="wrap-anywhere" key={p}>
              {p}
            </li>
          ))}
        </ul>
        <Separator />
        <div className="flex items-center justify-between">
          <h3 className="font-medium">事件请求示例</h3>
          <Button variant="outline" size="sm" onClick={() => copy("JSON", request)}>
            <CopyIcon data-icon="inline-start" />
            {copied === "JSON" ? "已复制" : "复制 JSON"}
          </Button>
        </div>
        <pre className="rounded-lg bg-muted p-4 text-xs whitespace-pre-wrap wrap-anywhere">{request}</pre>
        <h3 className="font-medium">成功回执</h3>
        <pre className="rounded-lg bg-muted p-4 text-xs whitespace-pre-wrap wrap-anywhere">{response}</pre>
        {results.map(line => <p className="wrap-anywhere" key={line}>{line}</p>)}
      </section>
      <SheetFooter className="shrink-0 border-t px-[30px] py-[18px]">
        <Button className="self-end" onClick={() => copy("说明", guide)}>
          <CopyIcon data-icon="inline-start" />
          {copied === "说明" ? "已复制" : "复制接入说明"}
        </Button>
      </SheetFooter>
    </>
  )
}
