"use client"

import { useRef, useState, type FormEvent } from "react"
import { RotateCcwIcon, SearchIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Alert, AlertTitle } from "@/components/ui/alert"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { DataPagination } from "@/components/ui/pagination"
import { PeriodPicker } from "@/components/ui/period-picker"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { BillsWorkspace, FilterSelect } from "@/features/bills/components/bill-parts"
import { todayISO } from "@/features/bills/model"
import { useOrganization } from "@/features/organizations/organization-context"
import { useTimezone } from "@/features/preferences/timezone-store"
import { formatDateTime } from "@/lib/date-time"
import { AppealDetailsContent, AppealStatusBadge, ReversalStatusBadge } from "./appeal-sheet"
import { APPEAL_STATUS_LABELS, REVERSAL_STATUS_LABELS, canSupplementAppeal, formatSupplementRemaining, getMockEpssAppealDetail, queryMockEpssAppealList, type AppealListFilters } from "../model"
import { useClaimAppeals } from "../store"
import { useClaimAppealAccess } from "../use-access"

type Filters = AppealListFilters
const emptyFilters: Filters = { from: "", to: "", waybillNo: "", billId: "", claimType: "all", status: "all", reversalStatus: "all" }
const quickPresets = [
  { key: "supplement_required", label: "待补充材料", status: "supplement_required", reversalStatus: "all" },
  { key: "pending", label: "待审核", status: "pending", reversalStatus: "all" },
  { key: "reviewing", label: "审核中", status: "reviewing", reversalStatus: "all" },
  { key: "pending_reversal", label: "待红冲", status: "all", reversalStatus: "pending_reversal" },
] as const

export function ClaimAppealsPage({ initialAppealId }: { initialAppealId?: string }) {
  const { organizationId, organizationReady } = useOrganization()
  const access = useClaimAppealAccess()
  if (!access.canQueryRead) return <Empty className="min-h-64"><EmptyHeader><EmptyTitle>无理赔申诉查询权限</EmptyTitle><EmptyDescription>请联系管理员开通页面权限。</EmptyDescription></EmptyHeader></Empty>
  if (initialAppealId && !organizationReady) return null
  return <ClaimAppealsForOrganization key={JSON.stringify([organizationId, initialAppealId])} allowSupplement={access.canQuerySupplement} initialAppealId={initialAppealId} />
}

function ClaimAppealsForOrganization({ allowSupplement, initialAppealId }: { allowSupplement: boolean; initialAppealId?: string }) {
  const { organizationId } = useOrganization()
  const timezone = useTimezone()
  const appealState = useClaimAppeals()
  const [draft, setDraft] = useState<Filters>(emptyFilters)
  const [query, setQuery] = useState<Filters>(emptyFilters)
  const [error, setError] = useState("")
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [selectedAppealId, setSelectedAppealId] = useState<string | null>(initialAppealId ?? null)
  const listScrollTop = useRef(0)
  const detailTrigger = useRef<HTMLElement | null>(null)
  const listResponse = queryMockEpssAppealList(appealState, organizationId, query, timezone)
  const claimTypeOptions = Object.fromEntries(listResponse.claimTypes.map((type) => [type, type]))
  const selectedQuickStatus = quickPresets.find((preset) => query.status === preset.status && query.reversalStatus === preset.reversalStatus && !query.from && !query.to && !query.waybillNo && !query.billId && query.claimType === "all")?.key ?? ""
  const rows = listResponse.rows
  const selectedAppeal = selectedAppealId ? getMockEpssAppealDetail(appealState, organizationId, selectedAppealId) : undefined
  const detailRows = selectedAppeal && !rows.some((appeal) => appeal.id === selectedAppeal.id) ? [selectedAppeal] : rows
  const records = detailRows.map((appeal) => ({ id: appeal.id, status: <AppealStatusBadge status={appeal.status} />, amount: appeal.claimCents, description: `${appeal.billId} · ${appeal.waybillNo}` }))
  const currentPage = Math.min(page, Math.max(1, Math.ceil(rows.length / pageSize)))
  function openDetail(appealId: string) { listScrollTop.current = window.scrollY; detailTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; setSelectedAppealId(appealId) }
  function returnToList() { setSelectedAppealId(null); window.requestAnimationFrame(() => { detailTrigger.current?.focus({ preventScroll: true }); window.scrollTo({ top: listScrollTop.current, behavior: "instant" }) }) }
  function applyQuery(filters: Filters, requireCondition = true) {
    const next = { ...filters, waybillNo: filters.waybillNo.trim(), billId: filters.billId.trim() }
    if (requireCondition && !next.from && !next.waybillNo && !next.billId && next.claimType === "all" && next.status === "all" && next.reversalStatus === "all") { setError("请至少选择一项查询条件"); return }
    if (next.from && next.to && (Date.parse(next.to) - Date.parse(next.from)) / 86_400_000 + 1 > 31) { setError("创建时间最多选择 31 天"); return }
    setError(""); setDraft(next); setQuery(next); setPage(1)
  }
  function search(event: FormEvent) { event.preventDefault(); applyQuery(draft) }
  function reset() { setDraft(emptyFilters); setQuery(emptyFilters); setError(""); setPage(1); setSelectedAppealId(null) }
  function applyQuickStatus(value: string) {
    const selected = quickPresets.find((preset) => preset.key === value)
    const preset: Filters = { ...emptyFilters, status: selected?.status ?? "all", reversalStatus: selected?.reversalStatus ?? "all" }
    setDraft(preset); setQuery(preset); setError(""); setPage(1)
  }
  return <div className="min-w-0">
    <div hidden={Boolean(selectedAppeal)}>
    {selectedAppealId && !selectedAppeal && <Alert className="mb-4"><AlertTitle>当前车队无法查看这条理赔申诉</AlertTitle></Alert>}
    <Table variant="grid" aria-label="理赔申诉查询结果" className="sm:min-w-[1300px]" viewportClassName="mx-4 mb-4 rounded-lg border" toolbar={
      <form onSubmit={search} className="flex flex-col gap-4">
        <FieldGroup className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <PeriodPicker triggerClassName="max-w-none" label="创建时间" selection={{ mode: "day", value: draft.to || todayISO(timezone), range: { start: draft.from || todayISO(timezone), end: draft.to || todayISO(timezone) } }} onChange={(selection) => { setDraft({ ...draft, from: selection.range?.start ?? selection.value, to: selection.range?.end ?? selection.value }); setError("") }} rangeOnly modes={["day"]} showGranularity={false} timeZone={timezone} placeholder={draft.from ? undefined : "选择创建时间"} />
          <Field>
            <FieldLabel htmlFor="appeal-search-waybill">运单号</FieldLabel>
            <Input id="appeal-search-waybill" value={draft.waybillNo} onChange={(event) => { setDraft({ ...draft, waybillNo: event.target.value }); setError("") }} placeholder="输入运单号" />
          </Field>
          <Field>
            <FieldLabel htmlFor="appeal-search-bill">派费账单编号</FieldLabel>
            <Input id="appeal-search-bill" value={draft.billId} onChange={(event) => { setDraft({ ...draft, billId: event.target.value }); setError("") }} placeholder="输入派费账单编号" />
          </Field>
          <FilterSelect id="appeal-search-type" label="理赔类型" value={draft.claimType} options={claimTypeOptions} onChange={(value) => { setDraft({ ...draft, claimType: value }); setError("") }} />
          <FilterSelect id="appeal-search-status" label="申诉状态" value={draft.status} options={APPEAL_STATUS_LABELS} onChange={(value) => { setDraft({ ...draft, status: value as Filters["status"] }); setError("") }} />
          <FilterSelect id="appeal-search-reversal-status" label="红冲状态" value={draft.reversalStatus} options={REVERSAL_STATUS_LABELS} onChange={(value) => { setDraft({ ...draft, reversalStatus: value as Filters["reversalStatus"] }); setError("") }} />
        </FieldGroup>
        {error && <FieldError role="alert">{error}</FieldError>}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <ToggleGroup type="single" variant="quick" spacing={1.5} value={selectedQuickStatus} onValueChange={applyQuickStatus} aria-label="申诉快速查询" className="max-w-full flex-wrap justify-start">{quickPresets.map((preset) => <ToggleGroupItem key={preset.key} value={preset.key} aria-label={`${preset.label} ${listResponse.quickCounts[preset.key]}`}><span>{preset.label}</span><span className="font-normal tabular-nums">{listResponse.quickCounts[preset.key]}</span></ToggleGroupItem>)}</ToggleGroup>
          <div className="flex items-center gap-2">
            <Button type="submit"><SearchIcon data-icon="inline-start" />查询</Button>
            <Button type="button" variant="outline" onClick={reset}><RotateCcwIcon data-icon="inline-start" />重置</Button>
          </div>
        </div>
      </form>
    } footer={<DataPagination page={currentPage} pageSize={pageSize} total={rows.length} pageSizeOptions={[10, 20, 50, 100]} onPageChange={setPage} onPageSizeChange={(value) => { setPageSize(value); setPage(1) }} />}>
      <TableHeader><TableRow>
        <TableHead>申诉单号</TableHead>
        <TableHead className="hidden sm:table-cell">派费账单编号</TableHead>
        <TableHead>运单号</TableHead>
        <TableHead className="hidden sm:table-cell">理赔类型</TableHead>
        <TableHead>申诉状态</TableHead>
        <TableHead className="hidden sm:table-cell">审核结果</TableHead>
        <TableHead className="hidden sm:table-cell">红冲状态</TableHead>
        <TableHead className="hidden sm:table-cell">红冲账单编号</TableHead>
        <TableHead className="hidden sm:table-cell">创建时间</TableHead>
        <TableHead className="hidden sm:table-cell">最近更新时间</TableHead>
        <TableHead sticky="right" className="w-40 min-w-40 text-center">操作</TableHead>
      </TableRow></TableHeader>
      <TableBody>
        {rows.slice((currentPage - 1) * pageSize, currentPage * pageSize).map((appeal) => <TableRow key={appeal.id}>
          <TableCell className="tabular-nums"><Button variant="link" size="xs" aria-label={`查看申诉单 ${appeal.id} 详情`} onClick={() => openDetail(appeal.id)}>{appeal.id}</Button></TableCell>
          <TableCell className="hidden tabular-nums sm:table-cell">{appeal.billId}</TableCell>
          <TableCell className="tabular-nums">{appeal.waybillNo}</TableCell>
          <TableCell className="hidden sm:table-cell">{appeal.claimType}</TableCell>
          <TableCell><div className="flex flex-col items-start gap-1"><AppealStatusBadge status={appeal.status} />{appeal.status === "supplement_required" && <span className="whitespace-nowrap text-xs tabular-nums text-destructive">{formatSupplementRemaining(appeal.supplementRemainingSeconds) ?? "剩余时长：—"}</span>}</div></TableCell>
          <TableCell className="hidden max-w-52 whitespace-normal sm:table-cell">{appeal.status === "approved" || appeal.status === "rejected" ? appeal.resultReasonType || "—" : "—"}</TableCell>
          <TableCell className="hidden sm:table-cell"><ReversalStatusBadge status={appeal.reversalStatus} /></TableCell>
          <TableCell className="hidden tabular-nums sm:table-cell">{appeal.reversalStatus === "reversed" ? appeal.reversalBillId || "—" : "—"}</TableCell>
          <TableCell className="hidden tabular-nums sm:table-cell">{formatDateTime(appeal.submittedAt, { timeZone: timezone })}</TableCell>
          <TableCell className="hidden tabular-nums sm:table-cell">{appeal.events[0] ? formatDateTime(appeal.events[0].time, { timeZone: timezone }) : "—"}</TableCell>
          <TableCell sticky="right" className="w-40 min-w-40 text-center"><div className="mx-auto flex w-32 items-center justify-start gap-1"><Button variant="link" size="xs" onClick={() => openDetail(appeal.id)}>详情</Button>{allowSupplement && canSupplementAppeal(appeal) && <Button variant="link" size="xs" onClick={() => openDetail(appeal.id)}>补充材料</Button>}</div></TableCell>
        </TableRow>)}
        {!rows.length && <TableRow><TableCell colSpan={11}>
          <Empty className="min-h-32"><EmptyHeader><EmptyTitle>未查询到申诉记录</EmptyTitle><EmptyDescription>调整查询条件后重试。</EmptyDescription></EmptyHeader></Empty>
        </TableCell></TableRow>}
      </TableBody>
    </Table>
    </div>
    {selectedAppeal && <BillsWorkspace title="理赔申诉详情" recordNoun="申诉" hideRecordHeader records={records} activeId={selectedAppeal.id} onNavigate={setSelectedAppealId} onReturn={returnToList}>
      {() => <AppealDetailsContent key={selectedAppeal.id} appeal={selectedAppeal} timezone={timezone} presentation="workspace" allowSupplement={allowSupplement} />}
    </BillsWorkspace>}
  </div>
}
