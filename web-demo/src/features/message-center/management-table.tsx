"use client"

import { useId, useState, type ReactNode } from "react"
import { RotateCcwIcon, SearchIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { DataPagination } from "@/components/ui/pagination"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table"
import { DemoViewError } from "./message-inbox"

type Filter<T> = {
  label: string
  allLabel: string
  options: Array<{ value: string; label: string }>
  valueOf: (row: T) => string
  matches?: (row: T, value: string) => boolean
}

type ManagementTableProps<T> = {
  label: string
  rows?: T[]
  error?: string
  reload: () => void
  columns: number
  header: ReactNode
  renderRow: (row: T) => ReactNode
  searchLabel: string
  searchText: (row: T) => string
  filter: Filter<T>
  secondaryFilter?: Filter<T>
  empty: string
  className?: string
  action?: ReactNode
}

const defaultQuery = { keyword: "", filter: "all", secondaryFilter: "all" }
const pageSizes = [10, 20, 50, 100]

export function MessageManagementTable<T>({
  label, rows, error, reload, columns, header, renderRow, searchLabel, searchText, filter, secondaryFilter, empty, className, action,
}: ManagementTableProps<T>) {
  const id = useId()
  const [draft, setDraft] = useState(defaultQuery)
  const [query, setQuery] = useState(defaultQuery)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(pageSizes[0])
  const filters = [["filter", filter], ["secondaryFilter", secondaryFilter]] as const
  const matches = rows?.filter((row) =>
    filters.every(([key, field]) => !field || query[key] === "all" ||
      (field.matches?.(row, query[key]) ?? field.valueOf(row) === query[key])) &&
    (!query.keyword || searchText(row).toLocaleLowerCase().includes(query.keyword))
  )
  const currentPage = Math.min(page, Math.max(1, Math.ceil((matches?.length ?? 0) / pageSize)))
  const pageRows = matches?.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const filtering = Boolean(query.keyword) || filters.some(([key]) => query[key] !== "all")
  const queryActions = <>
    <Button type="submit"><SearchIcon data-icon="inline-start" />查询</Button>
    <Button type="button" variant="outline" onClick={reset}><RotateCcwIcon data-icon="inline-start" />重置</Button>
  </>

  return <Table
    aria-label={label}
    className={className}
    viewportClassName="mx-4 mb-4 rounded-lg border"
    toolbar={<form className="flex flex-col gap-4" onSubmit={(event) => {
      event.preventDefault()
      setQuery({ ...draft, keyword: draft.keyword.trim().toLocaleLowerCase() })
      setPage(1)
    }}>
      <FieldGroup className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Field>
          <FieldLabel htmlFor={`${id}-keyword`}>{searchLabel}</FieldLabel>
          <Input id={`${id}-keyword`} value={draft.keyword} placeholder={`请输入${searchLabel}`} onChange={(event) => {
            setDraft({ ...draft, keyword: event.target.value })
          }} />
        </Field>
        {filters.map(([key, field]) => field && <Field key={key}>
          <FieldLabel htmlFor={`${id}-${key}`}>{field.label}</FieldLabel>
          <Select value={draft[key]} onValueChange={(value) => setDraft({ ...draft, [key]: value })}>
            <SelectTrigger id={`${id}-${key}`} className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent><SelectGroup>
              <SelectItem value="all">{field.allLabel}</SelectItem>
              {field.options.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
            </SelectGroup></SelectContent>
          </Select>
        </Field>)}
        {!action && <div className="flex items-end justify-end gap-2 sm:col-span-2">{queryActions}</div>}
      </FieldGroup>
      {action && <div className="flex flex-wrap items-center justify-between gap-3">
        {action}
        <div className="ml-auto flex items-center gap-2">{queryActions}</div>
      </div>}
    </form>}
    footer={matches && <DataPagination
      page={page}
      pageSize={pageSize}
      total={matches.length}
      pageSizeOptions={pageSizes}
      onPageChange={setPage}
      onPageSizeChange={(value) => { setPageSize(value); setPage(1) }}
    />}
  >
    <TableHeader><TableRow>{header}</TableRow></TableHeader>
    <TableBody>
      {error ? <TableRow><TableCell colSpan={columns} className="p-4 whitespace-normal"><DemoViewError error={error} onRetry={reload} /></TableCell></TableRow>
        : !pageRows ? <TableRow><TableCell colSpan={columns} className="p-4"><Skeleton className="h-24 w-full" aria-label={`正在加载${label}`} /></TableCell></TableRow>
        : pageRows.length ? pageRows.map(renderRow)
        : <TableRow><TableCell colSpan={columns} className="whitespace-normal">
          <Empty className="min-h-44"><EmptyHeader>
            <EmptyTitle>{filtering ? "没有匹配的记录" : empty}</EmptyTitle>
            {filtering && <EmptyDescription>调整查询条件后重试。</EmptyDescription>}
          </EmptyHeader></Empty>
        </TableCell></TableRow>}
    </TableBody>
  </Table>

  function reset() {
    setDraft(defaultQuery)
    setQuery(defaultQuery)
    setPage(1)
  }
}
