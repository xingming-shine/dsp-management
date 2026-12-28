"use client"

import Image from "next/image"
import { Fragment, useEffect, useState, type ReactNode } from "react"
import { ChartLineIcon, ChevronLeftIcon, ChevronRightIcon, Icon, ImageIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useTimezone } from "@/features/preferences/timezone-store"
import { formatMessageTime } from "@/lib/date-time"
import { cn } from "@/lib/utils"
import { AnnouncementBody } from "./announcement-body"
import type { AnnouncementLocale, AnnouncementNode, AnnouncementVersion, MessageMetric, MessageSubjectIdentity, SystemMessageRule, SystemVariableRange } from "./demo-types"
import { MessageSubjectAvatar } from "./message-subject-avatar"
import { systemCopyWithRanges } from "./system-message-catalog"
import { localizedMetric, metricSnapshot, systemVariables } from "./system-message-translations"

export const previewLabels = {
  zh: { center: "消息中心", untitled: "消息标题", sender: "通知", image: "通知配图", details: "消息详情", back: "返回", drivers: "司机明细", forward: "前往查看", unread: "未读", loading: "加载图片…", failed: "图片加载失败", retry: "重试", zoom: "放大图片" },
  en: { center: "Messages", untitled: "Message title", sender: "Notification", image: "Notification image", details: "Message details", back: "Back", drivers: "Driver details", forward: "Go to page", unread: "Unread", loading: "Loading image…", failed: "Image failed to load", retry: "Retry", zoom: "Enlarge image" },
  es: { center: "Mensajes", untitled: "Título del mensaje", sender: "Notificación", image: "Imagen de notificación", details: "Detalle del mensaje", back: "Volver", drivers: "Detalle por conductor", forward: "Ir a la página", unread: "Sin leer", loading: "Cargando imagen…", failed: "Error al cargar la imagen", retry: "Reintentar", zoom: "Ampliar imagen" },
}

export function AppPreview({ children }: { children: ReactNode }) {
  return <section aria-label="App 内容预览" className="flex min-w-0 flex-col gap-3">
    <h3 className="text-sm font-medium">App 内容预览</h3>
    {children}
  </section>
}

type PreviewProps = {
  language: AnnouncementLocale
  subject?: MessageSubjectIdentity
  publishedAt?: string
  driversOpen?: boolean
  onDriversOpen?: (open: boolean) => void
} & ({ rule: SystemMessageRule; content?: never } | { content: AnnouncementVersion; rule?: never })

export function MessageAppPreview({ language, subject, rule, content, publishedAt, driversOpen, onDriversOpen }: PreviewProps) {
  const [details, setDetails] = useState(false)
  const [sampleTime] = useState(() => new Date().toISOString())
  const timeZone = useTimezone()
  const time = publishedAt ?? sampleTime
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const refresh = () => setNow(new Date())
    const timer = window.setInterval(refresh, 10_000)
    window.addEventListener("focus", refresh)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener("focus", refresh)
    }
  }, [])
  const labels = previewLabels[language]
  const sender = subject?.names[language] ?? labels.sender
  const title = content?.title.trim() || labels.untitled
  const meta = <div className="flex min-w-0 items-center justify-between gap-1.5">
    <div className="flex min-w-0 items-center gap-1.5">
      <MessageSubjectAvatar name={sender} src={subject?.avatar} className="after:hidden" />
      <span className="text-[13px] leading-normal wrap-anywhere text-(--app-sender)">{sender}</span>
    </div>
    <div className="flex shrink-0 items-center gap-1.5">
      <time dateTime={time} className="text-xs whitespace-nowrap text-(--app-muted) tabular-nums">{formatMessageTime(time, language, { timeZone, full: details, now })}</time>
      {!details && <span role="img" aria-label={labels.unread} className="size-[7px] rounded-full bg-(--app-unread)" />}
    </div>
  </div>

  if (rule && driversOpen && rule.allowDriverDrill) {
    return <div lang={language} className="message-app-preview mx-auto w-full max-w-[390px] overflow-hidden rounded-2xl border">
      <div className="flex min-h-12 items-center gap-2 bg-(--app-card) px-4 py-2">
        <Button type="button" variant="ghost" size="sm" aria-label={labels.back} onClick={() => onDriversOpen?.(false)}>
          <ChevronLeftIcon aria-hidden="true" />
        </Button>
        <div className="min-w-0">
          <h4 className="font-semibold">{labels.drivers}</h4>
          <p className="text-xs wrap-anywhere text-(--app-muted)">
            {highlightedTemplate(rule.translations[language].title, systemVariables(rule.content.sampleVariables, language))}
          </p>
        </div>
      </div>
      <ul className="flex flex-col gap-2.5 px-4 py-3">
        {rule.content.previewDrivers?.map(driver => <li key={driver.id} className="min-w-0 rounded-xl bg-(--app-card) p-3.5">
          <div className="flex items-center gap-2.5">
            <span aria-hidden="true" className="flex size-8 items-center justify-center rounded-full bg-accent text-xs font-semibold text-(--app-action)">
              {driver.name.split(/\s+/).slice(0, 2).map(word => word[0]).join("").toLocaleUpperCase(language)}
            </span>
            <strong className="text-[15px] font-semibold wrap-anywhere">{driver.name}</strong>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 border-t border-(--app-line) pt-3 tabular-nums">
            {driver.metrics.map(metric => {
              const snapshot = metricSnapshot(metric, rule.metricNames.drivers)
              const { label, value } = localizedMetric(snapshot, language)
              return <div key={snapshot.code} className="min-w-0 wrap-anywhere only:col-span-2 only:flex only:items-baseline only:justify-between only:gap-2">
                <dt className="text-xs text-(--app-muted)">{label}</dt>
                <dd className="mt-0.5 text-sm font-semibold">{value}</dd>
              </div>
            })}
          </dl>
        </li>)}
      </ul>
    </div>
  }

  return <div lang={language} className="message-app-preview mx-auto w-full max-w-[390px] overflow-hidden rounded-2xl border">
    <div className="flex min-h-12 items-center gap-2 bg-(--app-card) px-4">
      {details && <Button type="button" variant="ghost" size="sm" aria-label={labels.back} onClick={() => setDetails(false)}>
        <ChevronLeftIcon aria-hidden="true" />
      </Button>}
      <span className={cn("text-base leading-tight", details ? "font-medium" : "font-semibold")}>{details ? labels.details : labels.center}</span>
    </div>
    <article className={cn("mx-4 my-3 flex min-w-0 flex-col gap-2 rounded-[12px] bg-(--app-card) px-4 py-3", content && (details ? "gap-3" : "pb-1"))}>
      {details && content ? <>
        <h4 className="text-lg leading-[1.4] font-semibold wrap-anywhere">{title}</h4>
        {meta}
        <AnnouncementBody content={content} renderImage={(src) => <PreviewImage key={src} src={src} language={language} />}
          className="border-t border-(--app-line) pt-3 text-sm leading-[1.6] whitespace-pre-wrap" />
      </> : <>
        {meta}
        {rule ? <SystemCardContent rule={rule} language={language} openDrivers={() => onDriversOpen?.(true)} /> :
          <AnnouncementSummary title={title} content={content} language={language} onDetails={() => setDetails(true)} />}
      </>}
    </article>
  </div>
}

function highlightedTemplate(template: string, variables: Record<string, string>) {
  return highlightedCopy(systemCopyWithRanges(template, variables))
}

export function highlightedCopy({ text, ranges = [] }: { text: string; ranges?: SystemVariableRange[] }) {
  return <>
    {ranges.map(({ start, end }, index) => <Fragment key={start}>
      {text.slice(ranges[index - 1]?.end ?? 0, start)}
      <span className="text-(--app-action)">{text.slice(start, end)}</span>
    </Fragment>)}
    {text.slice(ranges.at(-1)?.end ?? 0)}
  </>
}

function SystemCardContent({ rule, language, openDrivers }: { rule: SystemMessageRule; language: AnnouncementLocale; openDrivers: () => void }) {
  const labels = previewLabels[language]
  const template = rule.translations[language]
  const { metrics, appEntry, sampleVariables } = rule.content
  const variables = systemVariables(sampleVariables, language)
  const showDrivers = rule.supportsDriverDrill && rule.allowDriverDrill
  return <>
    <h4 className="text-[15px] leading-[1.35] font-medium wrap-anywhere">{highlightedTemplate(template.title, variables)}</h4>
    {template.body && <p className="text-xs leading-normal whitespace-pre-wrap wrap-anywhere text-(--app-body)">{highlightedTemplate(template.body, variables)}</p>}
    <MessageMetrics metrics={metrics.map(metric => metricSnapshot(metric, rule.metricNames.summary))} language={language} />
    {showDrivers && <Button type="button" variant="ghost" onClick={openDrivers} className="flex min-h-11 justify-start items-center gap-2 rounded-[8px] bg-(--app-inset) px-3 text-[13px] text-(--app-driver)">
      <Icon aria-hidden="true" className="size-4" iconNode={[
        ["circle", { cx: "12", cy: "12", r: "10", key: "rim" }],
        ["path", { d: "M2 10h20M5 10q6 2 6 12M19 10q-6 2-6 12", key: "spokes" }],
      ]} />
      {labels.drivers}
      <ChevronRightIcon aria-hidden="true" className="ms-auto size-4 text-(--app-muted)" />
    </Button>}
    {appEntry && <div className={cn("flex items-center justify-end gap-1.5 text-xs text-(--app-action)", showDrivers && "mt-2")}>
      {labels.forward}<ChevronRightIcon aria-hidden="true" className="size-4" />
    </div>}
  </>
}

export function MessageMetrics({ metrics, language, adaptive }: {
  metrics: MessageMetric[]
  language: AnnouncementLocale
  adaptive?: boolean
}) {
  if (!metrics.length) return null
  return <dl className={cn(
    "grid gap-x-3 gap-y-2 tabular-nums",
    adaptive
      ? "grid-cols-[repeat(auto-fit,minmax(min(7.5rem,100%),1fr))] [&>div]:max-w-44"
      : "grid-cols-2",
    // Two max-w-44 cards plus gap-x-3.
    adaptive && metrics.length === 2 && "max-w-91",
  )}>
      {metrics.map(metric => localizedMetric(metric, language)).map(({ label, value }, index) => <div key={metrics[index].code ?? metrics[index].label} className="relative isolate min-w-0 rounded-[8px] bg-(--app-metric) p-3 wrap-anywhere">
        <dt className="text-xs leading-[1.35] text-(--app-muted)">{label}</dt>
        <dd className="mt-1 text-base leading-[1.35] font-semibold">
          {value}
          <ChartLineIcon aria-hidden="true" className="absolute right-2 bottom-[5px] -z-10 size-8 text-(--app-chart) opacity-24" />
        </dd>
      </div>)}
    </dl>
}

function firstImage(nodes?: AnnouncementNode[]): string | undefined {
  for (const node of nodes ?? []) {
    if (node.type === "image") return node.attrs.src
    if ("content" in node) {
      const image = firstImage(node.content)
      if (image) return image
    }
  }
}

export function AnnouncementSummary({ title, content, language, onDetails }: {
  title: string
  content: AnnouncementVersion
  language: AnnouncementLocale
  onDetails: () => void
}) {
  const labels = previewLabels[language]
  const summary = content.body.trim().replace(/\n(?:[^\S\n]*\n)+/g, "\n")
  const thumbnail = firstImage(content.richText?.content) ?? content.image
  return <>
    <h4 className="line-clamp-2 text-[15px] leading-[1.35] font-medium wrap-anywhere">{title}</h4>
    {summary && <p className="line-clamp-3 text-xs leading-5 whitespace-pre-wrap wrap-anywhere text-(--app-body)">{summary}</p>}
    {thumbnail && <PreviewImage key={thumbnail} src={thumbnail} language={language} thumbnail />}
    <div className="flex justify-end border-t border-(--app-line)">
      <Button type="button" variant="ghost" size="sm" className="min-h-11 px-0 has-data-[icon=inline-end]:pe-0" onClick={onDetails}>
        <span className="text-xs text-(--app-secondary)">{labels.details}</span>
        <ChevronRightIcon data-icon="inline-end" aria-hidden="true" className="text-(--app-secondary)" />
      </Button>
    </div>
  </>
}

export function PreviewImage({ src, language, thumbnail = false }: { src: string; language: AnnouncementLocale; thumbnail?: boolean }) {
  const labels = previewLabels[language]
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading")
  const [zoomed, setZoomed] = useState(false)
  const image = <Image src={src} alt={labels.image} width={thumbnail ? 80 : 720} height={thumbnail ? 64 : 400}
    unoptimized loading="eager" onLoad={() => setStatus("ready")} onError={() => setStatus("failed")}
    className={cn("w-full rounded-[8px]", thumbnail ? "h-full object-contain" : "h-auto")} />

  return <figure className={cn("relative min-w-0 rounded-[8px] bg-(--app-inset)", thumbnail ? "h-16 w-20 overflow-hidden" : "overflow-x-auto")}>
    {status !== "ready" && <div role="status" className={cn("flex flex-col items-center justify-center gap-1 p-1 text-center whitespace-normal text-(--app-secondary)", thumbnail ? "h-full text-[11px]" : "min-h-20 text-xs")}>
      <ImageIcon className="size-4" aria-hidden="true" />
      {status === "loading" ? labels.loading : labels.failed}
      {!thumbnail && status === "failed" && <Button type="button" variant="ghost" size="sm" onClick={() => setStatus("loading")}>{labels.retry}</Button>}
    </div>}
    {status !== "failed" && <div className={cn(status === "loading" && "invisible absolute inset-0", thumbnail && "h-full")}>
      {thumbnail ? image : <Button type="button" variant="ghost" aria-label={labels.zoom} aria-pressed={zoomed}
        className={cn("block h-auto p-0", zoomed ? "w-[200%] cursor-zoom-out" : "w-full cursor-zoom-in")}
        onClick={() => setZoomed(!zoomed)}>{image}</Button>}
    </div>}
  </figure>
}
