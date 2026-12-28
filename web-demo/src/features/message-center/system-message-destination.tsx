"use client"

import type { DriverDetailResult } from "./message-scene"
import { driverDisplayMetrics } from "./system-message-translations"
import Link from "next/link"
import { useState } from "react"
import { Alert, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ProblemTaskList } from "@/features/live-dashboard/components/problem-task-list"
import { useOrganization } from "@/features/organizations/organization-context"
import { useTimezone } from "@/features/preferences/timezone-store"
import { formatDateTime } from "@/lib/date-time"
import { inboxLink } from "./demo-client"
import type { DemoMessage, SystemMessageDetails } from "./demo-types"
import { MessageMetrics, SystemMessageSummary } from "./system-message-content"
import { useDemoView } from "./use-demo-view"

function DriverBreakdown({ message }: { message: DemoMessage }) {
  const query = new URLSearchParams({ view: "system-detail", level: "drivers", organizationId: message.organizationId, messageId: message.id })
  const { data, error, reload } = useDemoView<DriverDetailResult>(query.toString())
  if (error) return <Alert variant="destructive"><AlertTitle>{error}</AlertTitle><Button variant="outline" size="sm" onClick={reload}>重试</Button></Alert>
  if (!data) return <Skeleton aria-label="正在加载司机明细" className="h-24 w-full" />
  const rows = data.drivers.map(row => ({ ...row, metrics: driverDisplayMetrics(row.metrics, message.system?.driverMetricNames) }))
  if (!rows.length) return <p className="text-sm text-muted-foreground">本次统计窗口暂无可查看的司机明细。</p>
  return <Table variant="grid" aria-label={`${message.title}司机明细`} className="min-w-[46rem]">
    <TableHeader><TableRow><TableHead>司机姓名</TableHead>{rows[0].metrics.map(({ label }) => <TableHead key={label}>{label}</TableHead>)}</TableRow></TableHeader>
    <TableBody>{rows.map((item) => <TableRow key={item.driverId}>
      <TableCell>{item.driverName}</TableCell>{item.metrics.map(({ label, value }) => <TableCell key={label} className="tabular-nums">{value}</TableCell>)}
    </TableRow>)}</TableBody>
  </Table>
}

export function SystemMessageDestination({ message, problem }: { message: DemoMessage; problem?: SystemMessageDetails["problem"] }) {
  const [expanded, setExpanded] = useState(false)
  const { organizationId, organizationReady, organization } = useOrganization()
  const timeZone = useTimezone()
  if (!organizationReady) return <Skeleton className="h-32 w-full" aria-label="正在加载车队数据" />
  if (organizationId !== message.organizationId || !message.system) {
    return <Alert variant="destructive"><AlertTitle>当前车队无法查看这条消息的详情</AlertTitle></Alert>
  }

  return <div className="flex min-w-0 flex-col gap-4">
    <div><Button variant="outline" asChild><Link href={inboxLink(organizationId)}>返回消息中心</Link></Button></div>
    {problem ? <>
      <Card>
        <CardHeader><CardTitle>问题件详情</CardTitle><CardDescription>{problem.waybill} · {organization.name}</CardDescription></CardHeader>
        <CardContent><MessageMetrics metrics={[
          { label: "司机", value: problem.driver },
          { label: "问题件类型", value: problem.type },
          { label: "处理指令", value: problem.instruction },
          { label: "截止时间", value: formatDateTime(problem.deadline, { timeZone }) },
        ]} /></CardContent>
      </Card>
      <ProblemTaskList metric="pending" initialTaskId={problem.taskId} />
    </> : <Card>
      <CardHeader><CardTitle>{message.title} · 车队汇总</CardTitle><CardDescription>{organization.name} · 消息发布时的统计快照</CardDescription></CardHeader>
      <CardContent className="grid gap-4">
        <SystemMessageSummary content={message.system} />
        {message.system.allowDriverDrill ? <>
          <div><Button type="button" variant="outline" aria-expanded={expanded} aria-controls="message-driver-breakdown" onClick={() => setExpanded(!expanded)}>{expanded ? "收起司机明细" : "查看司机明细"}</Button></div>
          <section id="message-driver-breakdown" aria-label="司机明细" hidden={!expanded}>{expanded && <DriverBreakdown message={message} />}</section>
        </> : null}
      </CardContent>
    </Card>}
  </div>
}
