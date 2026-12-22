"use client"

import Link from "next/link"
import { useState } from "react"
import { ArrowLeftIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useOrganization } from "@/features/organizations/organization-context"
import { formatDateRange } from "@/lib/date-time"
import { AssessmentMetrics, DemoViewError } from "./message-inbox"
import { useDemoView } from "./use-demo-view"
import type { AssessmentDetails, AssessmentSummary } from "./demo-types"

export function AssessmentCockpit({ messageId }: { messageId: string }) {
  const { organizationId, organization, organizationReady } = useOrganization()
  return organizationReady
    ? <ScopedAssessment key={`${organizationId}/${messageId}`} organizationId={organizationId} organizationName={organization.name} messageId={messageId} />
    : <Skeleton className="h-40 w-full" aria-label="正在加载车队" />
}

function ScopedAssessment({ organizationId, organizationName, messageId }: { organizationId: string; organizationName: string; messageId: string }) {
  const [expanded, setExpanded] = useState(false)
  const query = new URLSearchParams({ view: "assessment", organizationId, messageId }).toString()
  const summary = useDemoView<AssessmentSummary>(query)
  const detail = useDemoView<AssessmentDetails>(expanded ? `${query}&level=drivers` : "")
  const target = detail.data?.summary.target ?? 0
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">车队考核</h1>
        <Button variant="outline" asChild><Link href="/message-center"><ArrowLeftIcon data-icon="inline-start" />返回消息中心</Link></Button>
      </div>
      {summary.error ? <DemoViewError error={summary.error} onRetry={summary.reload} /> : null}
      {!summary.data && !summary.error ? <Skeleton className="h-40 w-full" aria-label="正在加载车队考核" /> : null}
      {summary.data ? (
        <Card>
          <CardHeader>
            <CardTitle>{organizationName} · {summary.data.metric}</CardTitle>
            <CardDescription>{summary.data.week}（{formatDateRange(summary.data.start, summary.data.end)}）· 评估版本 {summary.data.version}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <AssessmentMetrics summary={summary.data} />
            <p className="text-sm text-muted-foreground tabular-nums">妥投 {summary.data.signed} 件 / 应妥投 {summary.data.assigned} 件</p>
          </CardContent>
          {summary.data.allowDriverDrill !== false ? <CardFooter>
            <Button aria-expanded={expanded} aria-controls="assessment-driver-detail" onClick={() => setExpanded(!expanded)}>
              {expanded ? "收起司机明细" : "查看司机明细"}
            </Button>
          </CardFooter> : null}
        </Card>
      ) : null}
      {expanded ? (
        <section id="assessment-driver-detail" className="flex min-w-0 flex-col gap-3">
          <div>
            <h2 className="text-lg font-medium">司机明细</h2>
            <p className="text-sm text-muted-foreground">{organizationName} · {summary.data?.week} · 评估版本 {summary.data?.version}</p>
          </div>
          {detail.error ? <DemoViewError error={detail.error} onRetry={detail.reload} /> : null}
          {!detail.data && !detail.error ? <Skeleton className="h-32 w-full" aria-label="正在加载司机明细" /> : null}
          {detail.data ? (
            <div className="overflow-hidden rounded-lg border bg-card">
              <Table variant="grid">
                <TableHeader><TableRow><TableHead>司机</TableHead><TableHead>路区</TableHead><TableHead>妥投件量</TableHead><TableHead>应妥投件量</TableHead><TableHead>妥投率</TableHead><TableHead>达标状态</TableHead></TableRow></TableHeader>
                <TableBody>
                  {detail.data.rows.map((row) => (
                    <TableRow key={row.id}>
                      <TableCell>{row.name}</TableCell><TableCell>{row.route}</TableCell><TableCell className="tabular-nums">{row.signed}</TableCell>
                      <TableCell className="tabular-nums">{row.assigned}</TableCell><TableCell className="tabular-nums">{row.rate}%</TableCell>
                      <TableCell><Badge variant={row.rate >= target ? "success" : "warning"} size="sm">{row.rate >= target ? "已达标" : "未达标"}</Badge></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  )
}
