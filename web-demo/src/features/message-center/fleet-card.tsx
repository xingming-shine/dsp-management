"use client"

import { guideCopy, type DriverDetailResult } from "./message-scene"
import { driverDisplayMetrics } from "./system-message-translations"
import Link from "next/link"
import { useCallback, useEffect } from "react"
import { ChevronRightIcon, ContactRoundIcon } from "lucide-react"
import { toast } from "sonner"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Empty, EmptyTitle } from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { useTimezone } from "@/features/preferences/timezone-store"
import { formatMessageTime } from "@/lib/date-time"
import { cn } from "@/lib/utils"
import { AnnouncementBody } from "./announcement-body"
import { localizedAnnouncement } from "./announcement-content"
import { runDemoAction } from "./demo-client"
import type { AnnouncementLocale, DemoInboxScope, InboxMessage, MessageSubjectIdentity } from "./demo-types"
import { AnnouncementSummary, highlightedCopy, MessageMetrics, PreviewImage, previewLabels } from "./message-app-preview"
import { AssessmentMetrics, DemoViewError } from "./message-inbox"
import { MessageSubjectAvatar } from "./message-subject-avatar"
import { useDemoView } from "./use-demo-view"

type CardProps = {
  scope: Extract<DemoInboxScope, { viewer: "dsp" }>
  message: InboxMessage
  language: AnnouncementLocale
  expanded?: boolean
  onSubject?: (subject: MessageSubjectIdentity) => void
  onDetail: (id: string, kind: "drivers" | "message") => void
  retainUnread: (id: string) => void
  close: () => void
}
const updated = { zh: "已更新", en: "Updated", es: "Actualizado" }
const mark = { zh: "标为已读", en: "Mark as read", es: "Marcar como leído" }

export function senderOf(message: InboxMessage) {
  return message.subject ?? message.system?.subject
}

export function FleetCard({ message, scope, language, expanded, onSubject, onDetail, retainUnread, close }: CardProps) {
  const timeZone = useTimezone()
  const { id, readAt, revision, system, assessment, variableRanges } = message
  const content = localizedAnnouncement(message, language)
  const labels = previewLabels[language]
  const subject = senderOf(message)
  const name = subject?.names[language] ?? labels.sender
  const time = message.createdAt
  const prompt = system?.canNavigate && system.webTarget === "app-guide"
  const driverDemo = system?.canNavigate && system.webTarget === "drivers" && !system.webPath
  const copy = guideCopy[language]
  const href = (system?.canNavigate !== false && !prompt && system?.webPath) || (assessment ? "/data-cockpit?" + new URLSearchParams({ org: scope.organizationId, assessmentMessage: id }) : "")
  const manual = message.kind === "announcement"
  const titleRanges = variableRanges?.[language === "zh" ? "title" : language === "en" ? "titleEn" : "titleEs"]
  const bodyRanges = variableRanges?.[language === "zh" ? "body" : language === "en" ? "bodyEn" : "bodyEs"]
  const read = useCallback(() => {
    if (!readAt) void runDemoAction({ ...scope, action: "read", messageId: id, revision })
      .catch(error => toast.error(String(error)))
  }, [id, readAt, revision, scope])
  useEffect(() => { if (expanded) read() }, [expanded, read])

  const identity = <>
    <MessageSubjectAvatar name={name} src={subject?.avatar} className="after:hidden" />
    <span className="min-w-0 text-left whitespace-normal wrap-anywhere">{name}</span>
  </>
  return <article data-unread-system={!manual && !readAt && !expanded ? id : undefined}
    data-revision={revision} className={cn("flex min-w-0 flex-col gap-2 rounded-[12px] bg-(--app-card) px-4 py-3",
    manual && !expanded && "pb-1", expanded && "gap-3")}>
    {expanded && manual && <h3 className="text-lg font-semibold wrap-anywhere">{content.title}</h3>}
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-(--app-sender)">
      {onSubject && subject ? <Button variant="ghost" size="sm" className="h-auto min-w-0 shrink gap-2 px-0"
        onClick={() => onSubject(subject)}>{identity}</Button> :
        <span className="flex min-w-0 items-center gap-2 text-[13px]">{identity}</span>}
      <div className="ms-auto flex items-center gap-2">
        {!manual && message.updatedAt && <Badge size="sm" variant="secondary">{updated[language]}</Badge>}
        <time dateTime={time} className="shrink-0 text-xs whitespace-nowrap text-(--app-muted) tabular-nums">{formatMessageTime(time, language, { timeZone, full: expanded })}</time>
        {!readAt && !expanded && <Button variant="ghost" size="xs" className="-mx-1.5 w-6 p-0" title={mark[language]}
          aria-label={mark[language] + " · " + content.title} onClick={read}>
          <span className="size-2 rounded-full bg-(--app-unread)" />
        </Button>}
      </div>
    </div>
    {manual ? expanded
      ? <AnnouncementBody content={content} renderImage={src => <PreviewImage key={src} src={src} language={language} />}
        className="border-t border-(--app-line) pt-3 text-sm leading-relaxed whitespace-pre-wrap" />
      : <AnnouncementSummary language={language} title={content.title} content={content} onDetails={() => onDetail(id, "message")} />
    : <>
      <div className="relative flex flex-col gap-2">
        <h3 className="text-[15px] leading-snug font-medium wrap-anywhere">{highlightedCopy({ text: content.title, ranges: titleRanges })}</h3>
        {content.body && <p className="text-[13px] leading-5 whitespace-pre-wrap wrap-anywhere text-(--app-body)">
          {highlightedCopy({ text: content.body, ranges: bodyRanges })}
        </p>}
        {system && <MessageMetrics adaptive metrics={system.metrics} language={language} />}
        {assessment && <AssessmentMetrics summary={assessment} />}
        {!readAt && !expanded && <Button variant="ghost" aria-label={content.title} onClick={read}
          className="absolute inset-0 size-full cursor-pointer p-0 hover:bg-transparent" />}
      </div>
      {system?.allowDriverDrill && <Button variant="ghost" className="h-11 justify-start bg-(--app-inset)" onClick={() => onDetail(id, "drivers")}>
        <ContactRoundIcon data-icon="inline-start" />{labels.drivers}<ChevronRightIcon className="ms-auto" data-icon="inline-end" />
      </Button>}
      {prompt && <Dialog>
        <DialogTrigger asChild>
          <Button variant="link" size="sm" className="self-end has-data-[icon=inline-end]:pe-0" onClick={() => { retainUnread(id); read() }}>
            {labels.forward}<ChevronRightIcon data-icon="inline-end" />
          </Button>
        </DialogTrigger>
        <DialogContent showCloseButton={false} className="max-h-[calc(100dvh-32px)] gap-0 overflow-y-auto p-0 sm:max-w-sm">
          <DialogHeader className="p-[30px]">
            <DialogTitle>{copy.title}</DialogTitle>
            <DialogDescription>{copy.app}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="mx-0 mb-0 flex-row justify-end rounded-none bg-transparent px-[30px] py-[18px]">
            <DialogClose asChild><Button>{copy.done}</Button></DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>}
      {driverDemo && <Button variant="link" size="sm" className="self-end has-data-[icon=inline-end]:pe-0"
        onClick={() => { read(); toast.info({zh:"司机管理（原型演示）",en:"Driver management (demo)",es:"Gestión de conductores (demo)"}[language]) }}>
        {labels.forward}<ChevronRightIcon data-icon="inline-end" />
      </Button>}
      {href && <Button asChild variant="link" size="sm" className="self-end pe-0 has-data-[icon=inline-end]:pe-0">
        <Link href={href} onClick={() => { read(); close() }}>{labels.forward}<ChevronRightIcon data-icon="inline-end" /></Link>
      </Button>}
    </>}
  </article>
}

export function DriverDetails({ scope, message, language }: Pick<CardProps, "scope" | "message" | "language">) {
  const query = new URLSearchParams({ view: "system-detail", level: "drivers", ...scope, messageId: message.id })
  const { data, error, reload } = useDemoView<DriverDetailResult>(query.toString())
  if (error) return <DemoViewError error={error} onRetry={reload} />
  if (!data) return <Skeleton className="h-24" />
  return <div className="flex flex-col gap-3">
    <h3 className="font-medium wrap-anywhere">{localizedAnnouncement(message, language).title}</h3>
    {data.coverage === "PARTIAL" && <p className="text-sm text-muted-foreground">
      {{ zh: "仅显示有权查看的司机", en: "Only drivers you can access are shown.", es: "Solo se muestran los conductores autorizados." }[language]}
    </p>}
    {data.drivers?.length ? data.drivers.map(driver => <article key={driver.driverId} className="flex flex-col gap-3 rounded-xl bg-(--app-card) p-4">
      <h4 className="flex items-center gap-2 border-b pb-3 font-medium">
        <Avatar><AvatarFallback>{driver.driverName.split(/\s+/).map(item => item[0]).slice(0, 2).join("")}</AvatarFallback></Avatar>
        {driver.driverName}
      </h4>
      <MessageMetrics adaptive metrics={driverDisplayMetrics(driver.metrics, message.system?.driverMetricNames)} language={language} />
    </article>) : <Empty><EmptyTitle>{{ zh: "暂无司机明细", en: "No driver details", es: "Sin datos de conductores" }[language]}</EmptyTitle></Empty>}
  </div>
}
