"use client"

import Image from "next/image"
import Link from "next/link"
import { CircleAlertIcon } from "lucide-react"
import { useId, useRef } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { formatDate } from "@/lib/date-time"
import { cn } from "@/lib/utils"

import { getDeadline, type AssessmentMetric, type ReminderAssessment } from "./assessment"
import { englishMetricNames, scoreMetricCode } from "./demo-data"

export type ReminderLocale = "zh" | "en"

const copy = {
  zh: {
    titles: ["车队考核提醒", "车队考核预警", "车队切线/清退风险提醒"],
    duration: (count: number) => `连续 ${count} 周不达标`,
    contact: "如对标准或数据有异议，可联系大区中台说明。",
    metrics: (count: number) => `不达标指标（${count} 项）`,
    metric: "指标",
    current: (week?: string) => week ? `当前值（${week}）` : "当前值",
    target: "标准值",
    empty: "指标详情暂不可用",
    missing: "数据暂缺",
    points: "分",
    close: "我已知晓",
    details: "查看详情",
  },
  en: {
    titles: ["Fleet performance notice", "Fleet performance warning", "Route reduction or offboarding risk"],
    duration: (count: number) => `${count} ${count === 1 ? "week" : "weeks"} below standard`,
    contact: "Contact regional operations if you have questions about the standards or results.",
    metrics: (count: number) => `Metrics below standard (${count})`,
    metric: "Metric",
    current: (week?: string) => week ? `Current (${week})` : "Current",
    target: "Standard",
    empty: "Metric details are temporarily unavailable",
    missing: "Data unavailable",
    points: "pts",
    close: "Got it",
    details: "View details",
  },
} as const

export const reminderCopy = copy

const artworkLayers = [
  { name: "ground-glow", width: 440, height: 120 },
  { name: "pulse-halo", width: 360, height: 360 },
  { name: "wave-left", width: 140, height: 168 },
  { name: "wave-right", width: 140, height: 168 },
  { name: "siren", width: 230, height: 240 },
  { name: "parcels", width: 187, height: 163 },
]

function FleetReminderArtwork() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none relative w-16 self-stretch select-none min-[360px]:w-20 min-[390px]:w-24 sm:w-40"
    >
      <div className="fleet-reminder-artwork absolute inset-x-0 -top-12 aspect-[24/17] sm:-top-[4.25rem]">
        {artworkLayers.map(({ name, width, height }) => (
          <Image
            key={name}
            src={`/assets/fleet-reminder/${name}.png`}
            alt=""
            width={width}
            height={height}
            unoptimized
            loading="eager"
            className={`fleet-reminder-artwork__${name}`}
          />
        ))}
      </div>
    </div>
  )
}

function ReminderMessage({ assessment, businessDate, fleetName, locale }: {
  assessment: ReminderAssessment
  businessDate: string
  fleetName: string
  locale: ReminderLocale
}) {
  const cycle = assessment.overallCycle
  if (cycle === 3) {
    return locale === "zh"
      ? <>连续 3 周，<strong>{fleetName}</strong>在以下考核指标上未达到标准，将面临切线或清退！</>
      : <>For 3 consecutive weeks, <strong>{fleetName}</strong> missed the standards below and now faces route reduction or offboarding.</>
  }

  const deadline = getDeadline(assessment.periodEnd)!
  const ended = businessDate > deadline
  const date = (
    <time dateTime={deadline} className="rounded-sm bg-fleet-reminder-tint px-1 font-semibold whitespace-nowrap text-fleet-reminder-risk tabular-nums">
      {formatDate(deadline)}
    </time>
  )
  if (locale === "zh") {
    return <>
      {cycle === 1 ? "最近一周考核期，" : "连续 2 周，"}<strong>{fleetName}</strong>以下{cycle === 2 ? "考核" : ""}指标未达到标准
      {ended
        ? <>。本期整改期限已于 {date} 结束，请及时关注考核结果，预计周三更新。</>
        : <>，请于 {date} 当日结束前完成整改。</>}
      {cycle === 2 && " 若连续 3 周不达标，将面临切线或清退风险。"}
    </>
  }
  return <>
    {cycle === 1 ? "The latest assessment shows " : "For 2 consecutive weeks, "}
    <strong>{fleetName}</strong> missed the standards below.
    {ended
      ? <> The corrective action period ended {date}. Check for results, expected Wednesday.</>
      : <> Complete corrective action by the end of {date}.</>}
    {cycle === 2 && " 3 consecutive weeks below standard can lead to route reduction or offboarding."}
  </>
}

const numberOptions = { minimumFractionDigits: 2, maximumFractionDigits: 2 }
const scoreFormat = new Intl.NumberFormat("en-US", numberOptions)
const rateFormat = new Intl.NumberFormat("en-US", { ...numberOptions, style: "percent" })

function MetricRow({ metric, locale }: { metric: AssessmentMetric; locale: ReminderLocale }) {
  const text = copy[locale]
  const isScore = metric.metricCode === scoreMetricCode
  const current = metric.currentValue === null
    ? text.missing
    : isScore
      ? `${scoreFormat.format(metric.currentValue)} ${text.points}`
      : rateFormat.format(metric.currentValue)
  const target = metric.targetValue === null
    ? text.missing
    : isScore
      ? `${metric.targetValue} ${text.points}`
      : metric.targetValue
  return (
    <TableRow>
      <TableCell className="whitespace-normal">
        <div className="flex flex-col gap-0.5 py-2">
          <span className="font-medium">{locale === "en" ? englishMetricNames.get(metric.metricCode) ?? metric.metricName : metric.metricName}</span>
          <span className="text-fleet-reminder-risk">{text.duration(metric.consecutiveWeeks)}</span>
        </div>
      </TableCell>
      <TableCell className="font-medium whitespace-normal tabular-nums">{current}</TableCell>
      <TableCell className="whitespace-normal tabular-nums">{target}</TableCell>
    </TableRow>
  )
}

export function FleetReminderDialog({
  assessment, businessDate, fleetId, fleetName, locale, onDismiss, onShown,
}: {
  assessment: ReminderAssessment
  businessDate: string
  fleetId: string
  fleetName: string
  locale: ReminderLocale
  onDismiss: (restoreFocus: boolean) => void
  onShown: () => void
}) {
  const labelId = useId()
  const closeButton = useRef<HTMLButtonElement>(null)
  const text = copy[locale]
  const cycle = assessment.overallCycle

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onDismiss(true) }}>
      <DialogContent
        lang={locale === "zh" ? "zh-CN" : "en"}
        showCloseButton={false}
        className="flex max-h-[calc(100dvh-4rem)] w-[calc(100%-2rem)] flex-col gap-0 overflow-visible p-0 sm:max-h-[calc(100dvh-5rem)] sm:max-w-3xl motion-reduce:animate-none"
        overlayClassName="motion-reduce:animate-none"
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          closeButton.current?.focus({ preventScroll: true })
          onShown()
        }}
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <DialogHeader className="fleet-reminder-header relative z-10 grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-t-xl px-[30px] pt-[30px] pb-4">
          <div className="flex min-w-0 flex-col items-start gap-2">
            <div className="flex min-w-0 items-start gap-2">
              <CircleAlertIcon
                className="size-6 shrink-0 text-destructive-foreground [&>circle]:fill-destructive [&>circle]:stroke-destructive"
                aria-hidden="true"
              />
              <DialogTitle className="min-w-0 leading-snug break-words">{text.titles[cycle - 1]}</DialogTitle>
            </div>
            <Badge size="md" variant="destructive" className="bg-fleet-reminder-tint text-fleet-reminder-risk min-[360px]:ms-8">
              {text.duration(cycle)}
            </Badge>
          </div>
          <FleetReminderArtwork />
        </DialogHeader>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-[30px] pt-5 pb-[30px]">
          <DialogDescription asChild>
            <div className="mb-5 flex flex-col gap-2.5 leading-relaxed">
              <p className={cn(
                "rounded-lg bg-muted px-3 py-2.5",
                cycle === 1 ? "text-foreground" : "text-fleet-reminder-risk",
              )}>
                <ReminderMessage assessment={assessment} businessDate={businessDate} fleetName={fleetName} locale={locale} />
              </p>
              <p className="text-foreground">{text.contact}</p>
            </div>
          </DialogDescription>
          {assessment.metrics.length > 0 ? (
            <section aria-labelledby={labelId} className="flex min-w-0 flex-col gap-2">
              <h3 id={labelId} className="text-sm font-normal text-muted-foreground">{text.metrics(assessment.metrics.length)}</h3>
              <Table viewportClassName="max-h-64" aria-labelledby={labelId}>
                <TableHeader className="sticky top-0 z-10">
                  <TableRow>
                    <TableHead scope="col" className="w-1/2">{text.metric}</TableHead>
                    <TableHead scope="col" className="w-1/4">{text.current(assessment.assessmentWeek)}</TableHead>
                    <TableHead scope="col" className="w-1/4">{text.target}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {assessment.metrics.map((metric) => <MetricRow key={metric.metricCode} metric={metric} locale={locale} />)}
                </TableBody>
              </Table>
            </section>
          ) : (
            <Empty className="border">
              <EmptyHeader><EmptyTitle>{text.empty}</EmptyTitle></EmptyHeader>
            </Empty>
          )}
        </div>
        <DialogFooter className="mx-0 mb-0 shrink-0 flex-row flex-wrap justify-end bg-popover px-[30px] py-[18px]">
          <DialogClose asChild><Button ref={closeButton} variant="secondary">{text.close}</Button></DialogClose>
          <Button asChild>
            <Link
              href={`/data-cockpit?org=${encodeURIComponent(fleetId)}&view=overview#main`}
              onNavigate={() => onDismiss(false)}
            >{text.details}</Link>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
