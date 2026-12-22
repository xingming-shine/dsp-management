"use client"

import { useRef, useState } from "react"
import { DownloadIcon, LoaderCircleIcon, RotateCcwIcon, SearchIcon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { DataPagination } from "@/components/ui/pagination"
import { PeriodPicker } from "@/components/ui/period-picker"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Sheet, SheetContent } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { StatusMultiSelect } from "@/features/live-dashboard/components/status-multi-select"
import { useTimezone } from "@/features/preferences/timezone-store"
import { formatDateTime } from "@/lib/date-time"
import { mockSession } from "@/mocks/session"
import { downloadFeedback, fleetName } from "./demo-client"
import type { DemoCatalog, FeedbackEntry } from "./demo-types"
import { feedbackCutoff, feedbackDay, feedbackUsers, filterFeedback, type FeedbackQuery } from "./feedback"
import { FeedbackConversation, Highlight } from "./feedback-conversation"
import { DemoViewError } from "./message-inbox"
import { useDemoView } from "./use-demo-view"

const empty: FeedbackQuery = { user: "", keyword: "", fleets: [] }

export function FeedbackHistory({ catalog }: { catalog: DemoCatalog }) {
  const { data, error, reload } = useDemoView<FeedbackEntry[]>("view=feedback", true)
  const timeZone = useTimezone()
  const [draft, setDraft] = useState(empty)
  const [query, setQuery] = useState(empty)
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const [selected, select] = useState<FeedbackEntry>()
  const [exportTarget, setExportTarget] = useState<FeedbackEntry>()
  const [exportAll, setExportAll] = useState(false)
  const [pending, setPending] = useState<{ userId?: string }>()
  const trigger = useRef<HTMLButtonElement>(null)
  const now = new Date()
  const matches = data && filterFeedback(data, query, timeZone)
  const users = matches && feedbackUsers(matches)
  const current = Math.min(page, Math.max(1, Math.ceil((users?.length ?? 0) / size)))
  const filtered = Boolean(query.user || query.keyword || query.range || query.fleets.length)
  const canExport = mockSession.isSystemAdmin && mockSession.permissions.includes("download_file")
  const matchingCount = exportTarget ? matches?.filter(entry => entry.userId === exportTarget.userId).length ?? 0 : 0
  const totalCount = exportTarget ? data?.filter(entry => entry.userId === exportTarget.userId).length ?? 0 : 0

  async function startExport(userId?: string, all = false) {
    if (pending) return
    setPending({ userId })
    try {
      const count = await downloadFeedback(all ? empty : query, timeZone, userId)
      setExportTarget(undefined)
      toast.success(`导出成功，共 ${count} 条反馈`)
    } catch (reason) {
      toast.error(reason instanceof Error && reason.name === "Error" ? reason.message : "导出失败，请重试")
    } finally {
      setPending(undefined)
    }
  }

  const toolbar = (
    <form className="flex flex-col gap-4" onSubmit={event => {
      event.preventDefault()
      setQuery({ ...draft, user: draft.user.trim(), keyword: draft.keyword.trim() })
      setPage(1)
    }}>
      <FieldGroup className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Field>
          <FieldLabel htmlFor="feedback-user">用户</FieldLabel>
          <Input id="feedback-user" placeholder="请输入用户姓名或用户ID" value={draft.user}
            onChange={event => setDraft({ ...draft, user: event.target.value })} />
        </Field>
        <Field>
          <FieldLabel htmlFor="feedback-fleet">DSP 车队</FieldLabel>
          <StatusMultiSelect id="feedback-fleet" ariaLabel="DSP 车队" emptyLabel="全部车队"
            options={catalog.fleets.map(fleet => fleet.id)} getOptionLabel={id => fleetName(catalog, id)}
            value={draft.fleets} onValueChange={fleets => setDraft({ ...draft, fleets })} />
        </Field>
        <Field>
          <FieldLabel htmlFor="feedback-keyword">反馈内容</FieldLabel>
          <Input id="feedback-keyword" placeholder="请输入用户反馈关键词" value={draft.keyword}
            onChange={event => setDraft({ ...draft, keyword: event.target.value })} />
        </Field>
        <PeriodPicker label="反馈时间" rangeOnly showGranularity={false} timeZone={timeZone}
          earliestDay={feedbackDay(feedbackCutoff(now), timeZone)}
          triggerClassName="max-w-none" placeholder={draft.range ? undefined : "近六个月"}
          selection={{ mode: "day", value: draft.range?.end ?? feedbackDay(now, timeZone), range: draft.range }}
          onChange={({ range }) => setDraft({ ...draft, range })} />
      </FieldGroup>
      <div className="flex flex-wrap items-center gap-2">
        {canExport && <Button type="button" variant="outline" disabled={!matches?.length || Boolean(pending)}
          onClick={() => void startExport()}>
          {pending && !pending.userId
            ? <><LoaderCircleIcon className="animate-spin" data-icon="inline-start" />导出中…</>
            : <><DownloadIcon data-icon="inline-start" />导出</>}
        </Button>}
        <div className="ml-auto flex gap-2">
          <Button type="submit"><SearchIcon data-icon="inline-start" />查询</Button>
          <Button type="button" variant="outline" onClick={() => { setDraft(empty); setQuery(empty); setPage(1) }}>
            <RotateCcwIcon data-icon="inline-start" />重置
          </Button>
        </div>
      </div>
    </form>
  )

  return <>
    <Table aria-label="用户反馈记录" className="min-w-[52rem] table-fixed" viewportClassName="mx-4 mb-4 rounded-lg border"
      toolbar={toolbar}
      footer={users && <DataPagination page={current} pageSize={size} total={users.length}
        onPageChange={setPage} onPageSizeChange={value => { setSize(value); setPage(1) }} />}>
      <TableHeader><TableRow>
        <TableHead className="w-36">用户姓名</TableHead>
        <TableHead className="w-28">用户ID</TableHead>
        <TableHead className="w-28">DSP 车队</TableHead>
        <TableHead>{filtered ? "反馈内容" : "最新反馈内容"}</TableHead>
        <TableHead className="w-44" title={timeZone}>{filtered ? "反馈时间" : "最新反馈时间"}</TableHead>
        <TableHead sticky="right" className="w-40 text-center">操作</TableHead>
      </TableRow></TableHeader>
      <TableBody>
        {users?.slice((current - 1) * size, current * size).map(entry => (
          <TableRow key={entry.userId} data-state={selected?.userId === entry.userId ? "selected" : undefined}>
            <TableCell className="truncate" title={entry.userName}>{entry.userName}</TableCell>
            <TableCell className="truncate tabular-nums" title={entry.userId}>{entry.userId}</TableCell>
            <TableCell>{fleetName(catalog, entry.organizationId)}</TableCell>
            <TableCell>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span tabIndex={0} className="block truncate rounded-sm focus-visible:ring-1 focus-visible:ring-ring/35">
                    <Highlight text={entry.question} term={query.keyword} />
                  </span>
                </TooltipTrigger>
                <TooltipContent className="max-h-[60vh] max-w-90 wrap-anywhere whitespace-pre-wrap">{entry.question}</TooltipContent>
              </Tooltip>
            </TableCell>
            <TableCell className="tabular-nums">{formatDateTime(entry.createdAt, { timeZone })}</TableCell>
            <TableCell sticky="right" className="text-center">
              <div className="flex items-center justify-center gap-2">
                <Button variant="link" size="xs" onClick={event => { trigger.current = event.currentTarget; select(entry) }}>查看对话</Button>
                {canExport && <Button variant="link" size="xs" disabled={Boolean(pending)}
                  aria-label={`导出 ${entry.userName}（${entry.userId}）的反馈`}
                  aria-haspopup={filtered ? "dialog" : undefined}
                  onClick={event => {
                    if (!filtered) return void startExport(entry.userId)
                    trigger.current = event.currentTarget
                    setExportAll(false)
                    setExportTarget(entry)
                  }}>
                  {pending?.userId === entry.userId && !exportTarget ? "导出中…" : "导出"}
                </Button>}
              </div>
            </TableCell>
          </TableRow>
        ))}
        {!users?.length && <TableRow><TableCell colSpan={6} className="whitespace-normal">
          {error ? <DemoViewError error={error} onRetry={reload} /> :
            !users ? <Skeleton className="my-4 h-24" aria-label="正在加载用户反馈" /> :
              <Empty className="min-h-44"><EmptyHeader>
                <EmptyTitle>{filtered ? "没有匹配的反馈" : "暂无用户反馈"}</EmptyTitle>
                {filtered && <EmptyDescription>请调整查询条件后重试。</EmptyDescription>}
              </EmptyHeader></Empty>}
        </TableCell></TableRow>}
      </TableBody>
    </Table>
    <Dialog open={Boolean(exportTarget)} onOpenChange={open => { if (!open && !pending) setExportTarget(undefined) }}>
      <DialogContent className="max-h-[calc(100dvh-32px)] overflow-y-auto p-0" showCloseButton={!pending}
        onCloseAutoFocus={event => { event.preventDefault(); trigger.current?.focus({ preventScroll: true }) }}>
        <DialogHeader className="px-[30px] pt-[30px]">
          <DialogTitle>导出用户反馈</DialogTitle>
          <DialogDescription className="wrap-anywhere">{exportTarget?.userName}（用户 ID {exportTarget?.userId}）</DialogDescription>
        </DialogHeader>
        <FieldSet className="min-w-0 px-[30px] pb-3.5" disabled={Boolean(pending)}>
          <FieldLegend variant="label" id="feedback-export-range">导出范围</FieldLegend>
          <RadioGroup aria-labelledby="feedback-export-range" value={exportAll ? "all" : "matching"}
            onValueChange={value => setExportAll(value === "all")} disabled={Boolean(pending)}>
            <Field orientation="horizontal">
              <RadioGroupItem id="feedback-matching" value="matching" />
              <FieldLabel htmlFor="feedback-matching">当前筛选条件下的反馈（{matchingCount} 条）</FieldLabel>
            </Field>
            <Field orientation="horizontal">
              <RadioGroupItem id="feedback-all" value="all" />
              <FieldLabel htmlFor="feedback-all">近六个月全部反馈（{totalCount} 条）</FieldLabel>
            </Field>
          </RadioGroup>
        </FieldSet>
        <DialogFooter className="mx-0 mb-0 flex-row flex-wrap justify-end bg-transparent px-[30px] py-[18px]">
          <DialogClose asChild><Button variant="outline" disabled={Boolean(pending)}>取消</Button></DialogClose>
          <Button disabled={Boolean(pending) || !(exportAll ? totalCount : matchingCount)}
            onClick={() => exportTarget && void startExport(exportTarget.userId, exportAll)}>
            {pending ? <><LoaderCircleIcon className="animate-spin" data-icon="inline-start" />导出中…</> : "确认导出"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <Sheet open={Boolean(selected)} onOpenChange={open => { if (!open) select(undefined) }}>
      <SheetContent className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[640px]"
        onCloseAutoFocus={event => { event.preventDefault(); trigger.current?.focus({ preventScroll: true }) }}>
        {selected && <FeedbackConversation catalog={catalog} selected={selected} keyword={query.keyword}
          entries={data?.filter(entry => entry.userId === selected.userId) ?? []}
          error={error} reload={reload} />}
      </SheetContent>
    </Sheet>
  </>
}
