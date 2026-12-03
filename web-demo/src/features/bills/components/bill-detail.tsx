"use client"

import { useEffect, useMemo, useState, type ReactNode } from "react"
import { DownloadIcon, SearchIcon, RotateCcwIcon } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { DataPagination } from "@/components/ui/pagination"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { WorkflowPanel } from "@/features/withdrawal-mode/components/withdrawal-parts"
import { formatDate, formatDateRange, formatDateTime } from "@/lib/date-time"
import { useTimezone } from "@/features/preferences/timezone-store"
import { AppealEligibilityBadge, AppealSheet, AppealStatusBadge, type AppealPanel } from "@/features/claim-appeals/components/appeal-sheet"
import { APPEAL_STATUS_LABELS, canSupplementAppeal, claimBusinessKey, formatRemainingDuration, getWaybillAppealAvailability, isAppealEligibilityUnavailable, type AppealEligibility, type AppealStatus, type WaybillAppealAvailability } from "@/features/claim-appeals/model"
import { queryMockEpssBillClaimDetails } from "@/features/claim-appeals/mock-epss-bill-claims"
import { useClaimAppeals } from "@/features/claim-appeals/store"
import { useClaimAppealAccess } from "@/features/claim-appeals/use-access"
import { useOrganization } from "@/features/organizations/organization-context"
import { adjustmentDetails, claimDetails, deliveryDetails, type ClaimDetail } from "../mock-data"
import { downloadBill } from "../export"
import { gross, integer, type Bill } from "../model"
import { Amount, BillBadge, History, NoResults, unavailable } from "./bill-parts"

type Column<T> = { label: string; render: (row: T) => ReactNode; sticky?: "right" }
type AppealFilter = "all" | Exclude<WaybillAppealAvailability, "unavailable">
type StatusFilter = "all" | AppealStatus
const APPEAL_STATUS_OPTIONS: AppealStatus[] = ["pending", "supplement_required", "reviewing", "approved", "rejected"]
function DetailTable<T extends { id: string }>({ rows, columns, searchable, eligibilityFilter, statusFilter, rowKey, summary, name }: { rows: T[]; columns: Column<T>[]; searchable?: boolean; eligibilityFilter?: (row: T) => WaybillAppealAvailability; statusFilter?: (row: T) => AppealStatus | null; rowKey?: (row: T) => string; summary: (rows: T[]) => ReactNode; name: string }) {
  const [draft, setDraft] = useState("")
  const [query, setQuery] = useState("")
  const [eligibilityDraft, setEligibilityDraft] = useState<AppealFilter>("all")
  const [eligibilityQuery, setEligibilityQuery] = useState<AppealFilter>("all")
  const [statusDraft, setStatusDraft] = useState<StatusFilter>("all")
  const [statusQuery, setStatusQuery] = useState<StatusFilter>("all")
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const filtered = rows.filter((row) => row.id.toLowerCase().includes(query.toLowerCase()) && (!eligibilityFilter || eligibilityQuery === "all" || eligibilityFilter(row) === eligibilityQuery) && (!statusFilter || statusQuery === "all" || statusFilter(row) === statusQuery))
  const current = Math.min(page, Math.max(1, Math.ceil(filtered.length / size)))
  return <Table variant="grid" aria-label={name} viewportClassName="mx-4 mb-4 rounded-lg border" toolbar={<div className="@container/detail-query flex flex-col gap-4">{searchable && <form onSubmit={(event) => { event.preventDefault(); setQuery(draft.trim()); setEligibilityQuery(eligibilityDraft); setStatusQuery(statusDraft); setPage(1) }}><FieldGroup className="grid grid-cols-1 items-end gap-3 @4xl/detail-query:grid-cols-4"><Field><FieldLabel htmlFor={`search-${name}`}>运单号</FieldLabel><Input id={`search-${name}`} placeholder="输入运单号" value={draft} onChange={(event) => setDraft(event.target.value)} /></Field>{eligibilityFilter && <Field><FieldLabel htmlFor={`eligibility-${name}`}>是否可申诉</FieldLabel><Select value={eligibilityDraft} onValueChange={(value) => setEligibilityDraft(value as AppealFilter)}><SelectTrigger id={`eligibility-${name}`} className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectGroup><SelectItem value="all">全部</SelectItem><SelectItem value="eligible">可申诉</SelectItem><SelectItem value="ineligible">不可申诉</SelectItem><SelectItem value="appealed">已申诉</SelectItem></SelectGroup></SelectContent></Select></Field>}{statusFilter && <Field><FieldLabel htmlFor={`appeal-status-${name}`}>申诉状态</FieldLabel><Select value={statusDraft} onValueChange={(value) => setStatusDraft(value as StatusFilter)}><SelectTrigger id={`appeal-status-${name}`} className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectGroup><SelectItem value="all">全部</SelectItem>{APPEAL_STATUS_OPTIONS.map((status) => <SelectItem key={status} value={status}>{APPEAL_STATUS_LABELS[status]}</SelectItem>)}</SelectGroup></SelectContent></Select></Field>}<div className="flex justify-end gap-2 @4xl/detail-query:col-start-4"><Button type="submit"><SearchIcon data-icon="inline-start" />查询</Button><Button type="button" variant="outline" onClick={() => { setDraft(""); setQuery(""); setEligibilityDraft("all"); setEligibilityQuery("all"); setStatusDraft("all"); setStatusQuery("all"); setPage(1) }}><RotateCcwIcon data-icon="inline-start" />重置</Button></div></FieldGroup></form>}<div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted-foreground">{summary(filtered)}</div></div>} footer={<DataPagination page={current} pageSize={size} total={filtered.length} onPageChange={setPage} onPageSizeChange={(value) => { setSize(value); setPage(1) }} />}><TableHeader><TableRow>{columns.map((column) => <TableHead key={column.label} sticky={column.sticky}>{column.label}</TableHead>)}</TableRow></TableHeader><TableBody>{filtered.slice((current - 1) * size, current * size).map((row) => <TableRow key={rowKey?.(row) ?? row.id}>{columns.map((column) => <TableCell key={column.label} sticky={column.sticky} className="tabular-nums">{column.render(row)}</TableCell>)}</TableRow>)}{!filtered.length && <TableRow><TableCell colSpan={columns.length}><NoResults /></TableCell></TableRow>}</TableBody></Table>
}
function WaybillLink({ id }: { id: string }) { return <Button variant="link" size="xs" onClick={() => unavailable(`运单 ${id} 查询`)}>{id}</Button> }
export function BillDetail({ bill, initialTab, logsOnly = false, onClose, onLog, onDetail }: { bill: Bill; initialTab?: "claims"; logsOnly?: boolean; onClose: () => void; onLog: () => void; onDetail: () => void }) {
  const claimAccess = useClaimAppealAccess()
  const timezone = useTimezone()
  const { organizationId } = useOrganization()
  const { appeals } = useClaimAppeals(bill.kind === "delivery")
  const [appealPanel, setAppealPanel] = useState<AppealPanel | null>(null)
  const [now, setNow] = useState(() => new Date().toISOString())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date().toISOString()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  const [tab, setTab] = useState(initialTab ?? (bill.kind === "delivery" ? "delivery" : "claims"))
  const deliveries = useMemo(() => deliveryDetails(bill), [bill])
  const epssClaims = useMemo(() => queryMockEpssBillClaimDetails(bill.id, organizationId, appeals, now), [bill.id, organizationId, appeals, now])
  const originalClaimBillRows = useMemo(() => bill.kind === "claim" ? claimDetails(bill) : [], [bill])
  const claims = bill.kind === "delivery"
    ? [...epssClaims.rows].sort((a, b) => Number(b.eligibility.canAppeal) - Number(a.eligibility.canAppeal))
    : originalClaimBillRows
  const adjustments = useMemo(() => adjustmentDetails(bill), [bill])
  const label = logsOnly ? "操作日志" : bill.kind === "delivery" ? "派费明细" : "理赔明细"
  const eligibilityByClaim = new Map(epssClaims.rows.map((row) => [claimBusinessKey(bill.id, row.id, row.type), row.eligibility]))
  const eligibilityFor = (row: ClaimDetail): AppealEligibility => eligibilityByClaim.get(claimBusinessKey(bill.id, row.id, row.type)) ?? { canAppeal: false, deadlineAt: "", reasonCode: "WAYBILL_NOT_FOUND" }
  const openAppealDetail = (waybillNo: string, appealId: string) => setAppealPanel({ mode: "detail", billId: bill.id, waybillNo, appealId })
  const claimColumns: Column<ClaimDetail>[] = [
    { label: "日期", render: (row) => formatDate(row.date) },
    { label: "运单号", render: (row) => <WaybillLink id={row.id} /> },
    { label: "快递员", render: (row) => row.driver },
    { label: "邮编", render: (row) => row.zip },
    { label: "理赔类型", render: (row) => <Badge size="sm" variant="outline">{row.type}</Badge> },
  ]
  if (bill.kind === "delivery") {
    claimColumns.push(
      { label: "是否可申诉", render: (row) => { const eligibility = eligibilityFor(row); const remaining = eligibility.canAppeal && (eligibility.remainingSeconds ?? 0) > 0 ? formatRemainingDuration(eligibility.remainingSeconds) : null; return <div className="flex flex-col items-start gap-1"><AppealEligibilityBadge eligibility={eligibility} />{remaining && <span className="whitespace-nowrap text-xs tabular-nums text-destructive">剩余时长：{remaining}</span>}</div> } },
      { label: "申诉截止时间", render: (row) => formatDateTime(eligibilityFor(row).deadlineAt, { timeZone: timezone }) },
      { label: "申诉工单号", render: (row) => { const appeal = eligibilityFor(row).appeal; return appeal ? <Button variant="link" size="xs" aria-label={`查看申诉工单 ${appeal.id} 详情`} onClick={() => openAppealDetail(row.id, appeal.id)}>{appeal.id}</Button> : "—" } },
      { label: "申诉状态", render: (row) => { const eligibility = eligibilityFor(row); return eligibility.appeal ? <AppealStatusBadge status={eligibility.appeal.status} /> : isAppealEligibilityUnavailable(eligibility) ? "/" : "—" } },
    )
  }
  claimColumns.push(
    { label: "含税", render: () => "否" }, { label: "税率", render: () => `${bill.taxRate}%` }, { label: "申报货值(USD)", render: (row) => <Amount cents={row.declaredCents} /> }, { label: "结算重量(kg)", render: (row) => row.kg.toFixed(3) }, { label: "确认日期", render: (row) => formatDate(row.confirmedDate) }, { label: "费用合计_未税", render: (row) => <Amount cents={row.cents} /> },
  )
  if (bill.kind === "delivery") {
    claimColumns.push({ label: "操作", sticky: "right", render: (row) => { const eligibility = eligibilityFor(row); const appeal = eligibility.appeal; return <div className="flex items-center gap-1">{appeal ? <><Button variant="link" size="xs" onClick={() => openAppealDetail(row.id, appeal.id)}>详情</Button>{claimAccess.canBillSupplement && canSupplementAppeal(appeal) && <Button variant="link" size="xs" onClick={() => openAppealDetail(row.id, appeal.id)}>补充材料</Button>}</> : eligibility.canAppeal ? <Button variant="link" size="xs" disabled={!claimAccess.canCreate} aria-label={claimAccess.canCreate ? undefined : "发起申诉（当前角色无权限）"} onClick={() => setAppealPanel({ mode: "create", billId: bill.id, waybillNo: row.id, claimType: row.type })}>发起申诉</Button> : null}</div> } })
  }
  return <WorkflowPanel title={`${label} · ${bill.id}`} description={`${bill.fleet} · ${bill.supplier} · ${formatDateRange(bill.start, bill.end)}`} onClose={onClose} footer={() => <><Button variant="outline" onClick={() => { downloadBill(bill, timezone); toast.success("模拟账单已下载") }}><DownloadIcon data-icon="inline-start" />下载账单</Button><Button variant={logsOnly ? "default" : "outline"} onClick={logsOnly ? onDetail : onLog}>{logsOnly ? "查看明细" : "操作日志"}</Button></>}>
    <div><BillBadge status={bill.status} /></div>
    {logsOnly ? <History logs={bill.logs} /> : <>
      <dl className="grid grid-cols-2 gap-4 xl:grid-cols-4">{[
        { label: "账单票数", value: integer(bill.count) }, { label: "账单金额_含税", value: <Amount cents={gross(bill)} /> },
        { label: bill.kind === "delivery" ? "派件费_未税" : "理赔金额_未税", value: <Amount cents={bill.kind === "delivery" ? bill.deliveryCents : bill.claimCents} /> },
        { label: "调总账金额_未税", value: <Amount cents={bill.adjustmentCents} /> },
      ].map((metric) => <div key={metric.label} className="flex flex-col gap-2"><dt className="text-xs text-muted-foreground">{metric.label}</dt><dd className="text-xl font-medium tabular-nums">{metric.value}</dd></div>)}</dl>
      <Tabs value={tab} onValueChange={setTab} className="min-w-0 gap-4"><div className="overflow-x-auto pb-1"><TabsList variant="line" aria-label="账单明细类型">{bill.kind === "delivery" && <TabsTrigger value="delivery">账单明细</TabsTrigger>}{bill.kind === "claim" && <TabsTrigger value="claims">理赔明细</TabsTrigger>}<TabsTrigger value="adjustments">调总账明细</TabsTrigger>{bill.kind === "delivery" && <TabsTrigger value="claims">理赔明细</TabsTrigger>}</TabsList></div>
        <TabsContent value="delivery" className="min-w-0"><p className="mb-3 text-xs text-muted-foreground">时间按 {timezone} 展示 · 运单查询入口暂未接入</p><DetailTable name="派费运单明细" rows={deliveries} searchable summary={(rows) => <><span>账单票数：{integer(rows.length)}</span><span>费用合计_未税：<Amount cents={rows.reduce((sum, row) => sum + row.cents, 0)} /> USD</span></>} columns={[
          { label: "运单号", render: (row) => <WaybillLink id={row.id} /> }, { label: "目的城市", render: (row) => row.city }, { label: "目的州", render: (row) => row.state }, { label: "收件邮编", render: (row) => row.zip }, { label: "转运中心", render: (row) => row.hub }, { label: "车队", render: (row) => row.fleet }, { label: "区域/路线", render: (row) => row.route }, { label: "签收类型", render: (row) => row.signType }, { label: "快递员", render: (row) => row.driver }, { label: "快递员ID", render: (row) => row.driverId }, { label: "车队签入时间", render: (row) => formatDateTime(row.checkIn, { timeZone: timezone }) }, { label: "待出库时间", render: (row) => formatDateTime(row.outbound, { timeZone: timezone }) }, { label: "签收时间", render: (row) => formatDateTime(row.signedAt, { timeZone: timezone }) }, { label: "同天同点数", render: (row) => row.samePoint >= 2 ? <Badge size="sm" variant="secondary">{row.samePoint} · 同点派送</Badge> : row.samePoint }, { label: "第一票单号", render: (row) => <WaybillLink id={row.firstId} /> }, { label: "结算重量(kg)", render: (row) => row.kg.toFixed(3) }, { label: "结算重量(lb)", render: (row) => (row.kg * 2.20462262).toFixed(4) }, { label: "费用合计_未税", render: (row) => <Amount cents={row.cents} decimals={4} /> },
        ]} /></TabsContent>
        <TabsContent value="claims" className="min-w-0"><DetailTable key={bill.id} name="理赔明细" rows={claims} searchable eligibilityFilter={bill.kind === "delivery" ? (row) => getWaybillAppealAvailability(eligibilityFor(row)) : undefined} statusFilter={bill.kind === "delivery" ? (row) => eligibilityFor(row).appeal?.status ?? null : undefined} rowKey={(row) => claimBusinessKey(bill.id, row.id, row.type)} summary={(rows) => <><span>理赔记录数：{rows.length}</span>{bill.kind === "delivery" && <span>可申诉：{rows.filter((row) => eligibilityFor(row).canAppeal).length}</span>}{bill.kind === "delivery" && !claimAccess.canCreate && rows.some((row) => eligibilityFor(row).canAppeal) && <span>当前角色无发起申诉权限</span>}<span>费用合计_未税：<Amount cents={rows.reduce((sum, row) => sum + row.cents, 0)} /> USD</span></>} columns={claimColumns} /></TabsContent>
        <TabsContent value="adjustments" className="min-w-0"><DetailTable name="调总账明细" rows={adjustments} summary={(rows) => <><span>记录数：{rows.length}</span><span>调账金额_未税：<Amount cents={rows.reduce((sum, row) => sum + row.cents, 0)} /> USD</span></>} columns={[
          { label: "日期", render: (row) => formatDate(row.date) }, { label: "费用类型", render: (row) => row.type }, { label: "含税", render: () => "否" }, { label: "税率", render: () => `${bill.taxRate}%` }, { label: "调账金额_未税", render: (row) => <Amount cents={row.cents} /> }, { label: "调账说明", render: (row) => row.note }, { label: "快递员", render: (row) => row.driver }, { label: "快递员ID", render: (row) => row.driverId },
        ]} /></TabsContent>
      </Tabs>
    </>}
    {bill.kind === "delivery" && <AppealSheet panel={appealPanel} onChange={setAppealPanel} onClose={() => setAppealPanel(null)} />}
  </WorkflowPanel>
}
