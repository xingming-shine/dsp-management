"use client"

import { useTimezone } from "@/features/preferences/timezone-store"
import { formatDateTime } from "@/lib/date-time"
import { cn } from "@/lib/utils"
import type { MessageMetric, SystemMessageContent } from "./demo-types"

export function MessageMetrics({ metrics, className }: { metrics: MessageMetric[]; className?: string }) {
  if (!metrics.length) return null
  return <dl className={cn("grid grid-cols-2 gap-4 rounded-lg border p-4 sm:grid-cols-3", className)}>
    {metrics.map(({ label, value }) => <div key={label} className="min-w-0">
      <dt className="break-words text-xs text-muted-foreground">{label}</dt>
      <dd className="break-words text-base font-medium tabular-nums">{value}</dd>
    </div>)}
  </dl>
}

function SnapshotWindow({ snapshot }: { snapshot: NonNullable<SystemMessageContent["snapshot"]> }) {
  const timeZone = useTimezone()
  return <p className="text-xs text-muted-foreground tabular-nums">
    统计窗口　{formatDateTime(snapshot.start, { timeZone })} – {formatDateTime(snapshot.end, { timeZone })} · {timeZone} · {snapshot.version}
  </p>
}

export function SystemMessageSummary({ content }: { content: SystemMessageContent }) {
  return <div className="grid gap-3">
    {content.snapshot ? <SnapshotWindow snapshot={content.snapshot} /> : null}
    <MessageMetrics metrics={content.metrics} />
  </div>
}
