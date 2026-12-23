"use client"

import Image from "next/image"
import Link from "next/link"
import { ArrowRightIcon, BellIcon, RefreshCwIcon } from "lucide-react"
import { useState } from "react"
import { toast } from "sonner"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { useLocale } from "@/features/preferences/locale-store"
import { useTimezone } from "@/features/preferences/timezone-store"
import { formatDate, formatDateRange, formatMessageTime } from "@/lib/date-time"
import { cn } from "@/lib/utils"
import { runDemoAction } from "./demo-client"
import { AnnouncementBody } from "./announcement-body"
import { localizedAnnouncement } from "./announcement-content"
import { type AssessmentSummary, type DemoInbox, type DemoInboxScope, type InboxMessage, type MessageKind } from "./demo-types"
import { SystemMessageSummary } from "./system-message-content"
import { MessageSubjectAvatar } from "./message-subject-avatar"
import { useDemoView } from "./use-demo-view"

const kindLabels: Partial<Record<MessageKind, string>> = {
  assessment: "考核预警",
  announcement: "总部公告",
  training: "培训通知",
  shift: "排班变更",
}

function MessageSender({ message, language }: { message: InboxMessage; language: "zh" | "en" | "es" }) {
  const subject = message.subject ?? message.system?.subject
  if (subject) {
    const name = subject.names[language]
    return <span className="inline-flex min-w-0 items-center gap-2" lang={language}>
      <MessageSubjectAvatar name={name} src={subject.avatar} />
      <span className="break-words">{name}</span>
    </span>
  }
  const label = message.system?.topic ?? kindLabels[message.kind]
  return label ? <Badge variant="secondary">{label}</Badge> : null
}

export function AssessmentMetrics({ summary }: { summary: AssessmentSummary }) {
  return (
    <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3">
      <div><dt className="text-sm text-muted-foreground">实际值</dt><dd className="text-2xl font-medium tabular-nums">{summary.rate}%</dd></div>
      <div><dt className="text-sm text-muted-foreground">达标目标</dt><dd className="text-2xl font-medium tabular-nums">{summary.target}%</dd></div>
      <div><dt className="text-sm text-muted-foreground">距目标</dt><dd className="text-2xl font-medium tabular-nums">{Number((summary.target - summary.rate).toFixed(1))} 个百分点</dd></div>
    </dl>
  )
}

export function DemoViewError({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <Alert variant="destructive">
      <AlertTitle>暂时无法读取演示数据</AlertTitle>
      <AlertDescription>{error}</AlertDescription>
      {onRetry ? <Button variant="outline" size="sm" onClick={onRetry}>重试</Button> : null}
    </Alert>
  )
}

function MessageDetail({ message, language }: { message: InboxMessage; language: "zh" | "en" | "es" }) {
  const timeZone = useTimezone()
  const content = localizedAnnouncement(message, language)
  const summary = message.assessment
  const shift = message.shift
  const system = message.system
  const actionLabel = system?.webActionLabel ?? (system?.appAction === "problem-detail" ? "查看问题件详情" : system?.appAction === "web-guide" ? "查看理赔申诉" : "查看派送异常汇总")
  const assessmentHref = `/data-cockpit?${new URLSearchParams({ org: message.organizationId, assessmentMessage: message.id })}`
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2"><MessageSender message={message} language={language} />
          {message.updatedAt && <Badge variant="secondary">{updatedLabel[language]}</Badge>}
        </div>
        <CardTitle className="break-words">{content.title}</CardTitle>
        <CardDescription><time className="whitespace-nowrap tabular-nums" dateTime={message.createdAt}>
          {formatMessageTime(message.createdAt, language, { timeZone, full: true })}
        </time></CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {message.kind === "announcement" ? <AnnouncementBody content={content} /> : <>
          {content.body && <p className="whitespace-pre-wrap break-words">{content.body}</p>}
          {message.image && <Image src={message.image} alt="通知配图" unoptimized width={720} height={400} className="h-auto max-w-full rounded-md" />}
        </>}
        {summary ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">{summary.metric} · {summary.week} · {formatDateRange(summary.start, summary.end)} · {summary.version}</p>
            <AssessmentMetrics summary={summary} />
          </div>
        ) : null}
        {shift ? <p className="tabular-nums">新班次　{formatDate(shift.date)} · {shift.start} – {shift.end}</p> : null}
        {system ? <SystemMessageSummary content={system} /> : null}
      </CardContent>
      {summary ? <CardFooter><Button asChild><Link href={assessmentHref}>查看车队考核 <ArrowRightIcon data-icon="inline-end" /></Link></Button></CardFooter> : null}
      {system?.webPath ? <CardFooter><Button asChild><Link href={system.webPath}>{actionLabel}<ArrowRightIcon data-icon="inline-end" /></Link></Button></CardFooter> : null}
    </Card>
  )
}

const updatedLabel = { zh: "已更新", en: "Updated", es: "Actualizado" }
const withdrawnLabel = { zh: "消息已撤回", en: "Message withdrawn", es: "Mensaje retirado" }

export function MessageInbox({ scope, title = "收件箱", initialMessageId }: { scope: DemoInboxScope; title?: string; initialMessageId?: string }) {
  const [selection, setSelection] = useState<{ query: string; id: string } | null>(null)
  const timeZone = useTimezone()
  const locale = useLocale()
  const language = locale === "es-ES" ? "es" : locale === "en-US" ? "en" : "zh"
  const query = new URLSearchParams({ view: "inbox", ...scope }).toString()
  const { data, error, reload } = useDemoView<DemoInbox>(query, true)
  const selectedId = selection?.query === query ? selection.id : initialMessageId
  const selected = data?.messages.find((message) => message.id === selectedId)
  const withdrawn = selectedId && data?.withdrawnIds?.includes(selectedId)

  function open(message: InboxMessage) {
    setSelection({ query, id: message.id })
    if (!message.readAt) {
      void runDemoAction({ action: "read", ...scope, messageId: message.id, revision: message.revision }).catch((reason: unknown) => {
        toast.error(reason instanceof Error ? reason.message : "已读状态更新失败。")
      })
    }
  }

  if (error) return <DemoViewError error={error} onRetry={reload} />
  if (!data) return <Skeleton className="h-40 w-full" aria-label="正在加载消息" />

  return (
    <div className={cn("grid min-w-0 gap-4", scope.viewer === "dsp" && "lg:grid-cols-[minmax(17rem,0.8fr)_minmax(0,1.2fr)]")}>
      <Card className="min-w-0 self-start">
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{data.unread} 条未读</CardDescription>
          <Button variant="outline" size="sm" onClick={reload} className="col-start-2 row-span-2 row-start-1">
            <RefreshCwIcon data-icon="inline-start" />刷新
          </Button>
        </CardHeader>
        <CardContent className="grid gap-2">
          {data.messages.length ? data.messages.map((message) => (
            <Button
              key={message.id}
              variant={selected?.id === message.id ? "secondary" : "ghost"}
              onClick={() => open(message)}
              aria-pressed={selected?.id === message.id}
              className="h-auto w-full flex-col items-stretch gap-2 whitespace-normal text-left"
            >
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex flex-wrap items-center gap-2"><MessageSender message={message} language={language} />
                  {message.updatedAt && <Badge variant="secondary">{updatedLabel[language]}</Badge>}
                </span>
                {!message.readAt ? <Badge variant="secondary">未读</Badge> : null}
              </span>
              <span className="break-words font-medium">{localizedAnnouncement(message, language).title}</span>
              <time className="text-xs whitespace-nowrap text-muted-foreground tabular-nums" dateTime={message.createdAt}>
                {formatMessageTime(message.createdAt, language, { timeZone })}
              </time>
            </Button>
          )) : <Empty><EmptyHeader><EmptyMedia variant="icon"><BellIcon /></EmptyMedia><EmptyTitle>暂无消息</EmptyTitle><EmptyDescription>发布到当前账号的消息会出现在这里。</EmptyDescription></EmptyHeader></Empty>}
        </CardContent>
      </Card>
      {selected ? <MessageDetail message={selected} language={language} /> : null}
      {withdrawn && <Alert className="self-start"><AlertTitle>{withdrawnLabel[language]}</AlertTitle></Alert>}
    </div>
  )
}
