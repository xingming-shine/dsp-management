"use client"

import { useSearchParams } from "next/navigation"
import { useEffect, useRef, useState } from "react"
import { BellIcon, CheckCheckIcon, ChevronLeftIcon, SearchIcon, XIcon } from "lucide-react"
import { toast } from "sonner"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Empty, EmptyTitle } from "@/components/ui/empty"
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group"
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useOrganization } from "@/features/organizations/organization-context"
import { useLocale } from "@/features/preferences/locale-store"
import { mockSession } from "@/mocks/session"
import { cn } from "@/lib/utils"
import { localizedAnnouncement } from "./announcement-content"
import { runDemoAction } from "./demo-client"
import type { AnnouncementLocale, DemoInbox, DemoInboxScope, MessageSubjectIdentity } from "./demo-types"
import { FleetAssistant } from "./fleet-assistant"
import { DriverDetails, FleetCard, senderOf } from "./fleet-card"
import { previewLabels } from "./message-app-preview"
import { DemoViewError } from "./message-inbox"
import { MessageSubjectAvatar } from "./message-subject-avatar"
import { useVisibleMessages } from "./use-visible-messages"
import { useDemoView } from "./use-demo-view"

type Scope = Extract<DemoInboxScope, { viewer: "dsp" }>
const copy = {
  zh: { search: "搜索通知标题", all: "全部", only: "仅看未读", mark: "全部已读", confirm: "确认", cancel: "取消", ask: (n: number) => `将当前车队的 ${n} 条未读消息全部标为已读？`, none: "暂无消息", noMatch: "未找到匹配的通知", caughtUp: "暂无未读消息", withdrawn: "消息已撤回", missing: "消息不可用" },
  en: { search: "Search by title", all: "All", only: "Unread", mark: "Mark all as read", confirm: "Confirm", cancel: "Cancel", ask: (n: number) => `Mark all ${n} unread messages for this fleet as read?`, none: "No messages", noMatch: "No matching messages", caughtUp: "No unread messages", withdrawn: "Message withdrawn", missing: "Message unavailable" },
  es: { search: "Buscar por título", all: "Todos", only: "Sin leer", mark: "Marcar todo como leído", confirm: "Confirmar", cancel: "Cancelar", ask: (n: number) => `¿Marcar como leídos los ${n} mensajes sin leer de esta flota?`, none: "No hay mensajes", noMatch: "No hay coincidencias", caughtUp: "No hay mensajes sin leer", withdrawn: "Mensaje retirado", missing: "Mensaje no disponible" },
}

function Counter({ count, bell }: { count: number; bell?: boolean }) {
  return count > 0 ? <Badge variant="destructiveSolid" aria-hidden="true"
    className={cn("pointer-events-none absolute h-[18px] min-w-[18px] rounded-full px-1 py-0 text-[11px] leading-none font-normal tabular-nums",
      bell ? "-top-2 left-4" : "-top-1 -right-1.5")}>
    {count > 99 ? "99+" : count}
  </Badge> : null
}

export function FleetMessages() {
  const { organizationId, organizationReady, setOrganizationId } = useOrganization()
  const params = useSearchParams()
  const locale = useLocale()
  const linkedOrg = params.get("inbox") === "1" ? params.get("org") : null
  const changeFleet = linkedOrg && linkedOrg !== organizationId &&
    mockSession.organizations.some(item => item.id === linkedOrg)
  useEffect(() => {
    if (organizationReady && changeFleet && linkedOrg) setOrganizationId(linkedOrg)
  }, [organizationReady, changeFleet, linkedOrg, setOrganizationId])
  if (!organizationReady || changeFleet) return null
  const accountId = params.get("org") === organizationId ? params.get("accountId") : null
  return <InboxEntry key={JSON.stringify([organizationId, accountId])}
    scope={{ viewer: "dsp", organizationId, ...(accountId && { accountId }) }}
    language={locale === "es-ES" ? "es" : locale === "en-US" ? "en" : "zh"} />
}

function InboxClose() {
  return <SheetClose asChild>
    <Button variant="ghost" size="icon-sm" aria-label="关闭"><XIcon /></Button>
  </SheetClose>
}

function InboxEntry({ scope, language }: { scope: Scope; language: AnnouncementLocale }) {
  const params = useSearchParams()
  const linked = params.get("inbox") === "1"
  const [opened, setOpened] = useState(false)
  const { data: access } = useDemoView<{ messages: boolean; assistant: boolean }>(
    new URLSearchParams({ view: "access", ...scope }).toString(), true)
  const open = Boolean(access?.messages && (linked || opened))
  useEffect(() => {
    if (access && !access.messages && (opened || linked)) {
      const timer = setTimeout(() => {
        setOpened(false)
        if (linked) {
          const url = new URL(window.location.href)
          url.searchParams.delete("inbox")
          url.searchParams.delete("messageId")
          window.history.replaceState(null, "", url)
        }
      }, 0)
      return () => clearTimeout(timer)
    }
  }, [access, opened, linked])
  const initialId = linked ? params.get("messageId") : null
  const { data, error, reload } = useDemoView<DemoInbox>(access?.messages ? new URLSearchParams({ view: "inbox", ...scope }).toString() : "", true)
  const labels = previewLabels[language]
  function toggle(next: boolean) {
    setOpened(next)
    if (!next && linked) {
      const url = new URL(window.location.href)
      url.searchParams.delete("inbox")
      url.searchParams.delete("messageId")
      window.history.replaceState(null, "", url)
    }
  }
  return <>
    {access?.messages && <Sheet open={open} onOpenChange={toggle}>
      <Tooltip>
        <TooltipTrigger asChild><SheetTrigger asChild>
          <Button size="icon-sm" variant="ghost" className="relative me-1"
            aria-label={data?.unread ? `${labels.center}，${data.unread} ${language === "zh" ? "条未读" : labels.unread}` : labels.center}>
            <BellIcon /><Counter bell count={data?.unread ?? 0} />
          </Button>
        </SheetTrigger></TooltipTrigger>
        <TooltipContent>{labels.center}</TooltipContent>
      </Tooltip>
      <SheetContent lang={language} showCloseButton={false} className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[640px]">
        <SheetDescription className="sr-only">{labels.center}</SheetDescription>
        {data ? <Inbox key={initialId} data={data} scope={scope} language={language}
          initialId={initialId} close={() => toggle(false)} /> :
          <SheetHeader className="gap-5 p-[30px]">
            <div className="flex items-center justify-between gap-4">
              <SheetTitle>{labels.center}</SheetTitle>
              <InboxClose />
            </div>
            {error ? <DemoViewError error={error} onRetry={reload} /> : <Skeleton className="h-36" />}
          </SheetHeader>}
      </SheetContent>
    </Sheet>}
    {access?.assistant && <FleetAssistant scope={scope} language={language} hidden={open} />}
  </>
}

function MarkAll({ count, language, scope, onRead }: { onRead: () => void; count: number; language: AnnouncementLocale; scope: Scope }) {
  const text = copy[language]
  const [pending, setPending] = useState(false)
  const [open, setOpen] = useState(false)
  async function confirm() {
    setPending(true)
    try {
      await runDemoAction({ action: "read-all", ...scope })
      onRead()
      setOpen(false)
    } catch (error) {
      toast.error(String(error))
    } finally { setPending(false) }
  }
  return <AlertDialog open={open} onOpenChange={next => { if (!pending) setOpen(next) }}>
    <AlertDialogTrigger asChild><Button variant="link" size="sm" disabled={!count} className="px-0 has-data-[icon=inline-start]:ps-0">
      <CheckCheckIcon data-icon="inline-start" />{text.mark}
    </Button></AlertDialogTrigger>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>{text.mark}</AlertDialogTitle>
        <AlertDialogDescription>{text.ask(count)}</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel disabled={pending}>{text.cancel}</AlertDialogCancel>
        <AlertDialogAction disabled={pending} onClick={event => { event.preventDefault(); void confirm() }}>{text.confirm}</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
}

function Subjects({ data, language, select }: { data: DemoInbox; language: AnnouncementLocale; select: (subject: MessageSubjectIdentity) => void }) {
  const counts = new Map<string, number>()
  for (const message of data.messages) {
    const id = senderOf(message)?.id
    if (id && !message.readAt) counts.set(id, (counts.get(id) ?? 0) + 1)
  }
  return <div className="flex min-w-0 gap-1 overflow-x-auto py-1">
    {data.subjects?.map(subject => {
      const name = subject.names[language]
      const count = counts.get(subject.id) ?? 0
      return <Tooltip key={subject.id}>
        <TooltipTrigger asChild>
          <Button variant="ghost" className="h-auto min-w-0 flex-[1_0_5.75rem] flex-col gap-2 px-0 py-2"
            aria-label={count ? `${name} · ${count} ${previewLabels[language].unread}` : name}
            onClick={() => select(subject)}>
            <span className="relative">
              <MessageSubjectAvatar className="size-11 after:hidden" name={name} src={subject.avatar} size="default" />
              <Counter count={count} />
            </span>
            <span className="max-w-full truncate text-xs">{name}</span>
          </Button>
        </TooltipTrigger>
        <TooltipContent>{name}</TooltipContent>
      </Tooltip>
    })}
  </div>
}

type Detail = { kind: "drivers" | "message"; id: string }
type InboxProps = { data: DemoInbox; scope: Scope; language: AnnouncementLocale; initialId: string | null; close: () => void }

function Inbox({ data, scope, language, initialId, close }: InboxProps) {
  const text = copy[language]
  const labels = previewLabels[language]
  const focusStack = useRef<HTMLElement[]>([])
  const backButton = useRef<HTMLButtonElement>(null)
  const [search, setSearch] = useState("")
  const [filter, setFilter] = useState("all")
  const [subject, setSubject] = useState<MessageSubjectIdentity>()
  const [detail, setDetail] = useState<Detail | null>(initialId ? { kind: "message", id: initialId } : null)
  const current = data.messages.find(item => item.id === detail?.id)
  const selected = data.subjects?.find(item => item.id === subject?.id) ?? subject
  const keyword = search.trim().toLowerCase()
  // Keep rows in place during automatic reads and cross-platform prompts.
  const [retained, setRetained] = useState<Set<string>>(() => new Set())
  function retainUnread(id: string) {
    if (!selected && filter === "unread") setRetained(previous => new Set(previous).add(id))
  }
  const feed = useVisibleMessages(scope, data.messages, detail ? null : JSON.stringify([selected?.id, filter, keyword, language]), retainUnread)
  const results = data.messages.filter(item => (filter === "all" || !item.readAt || retained.has(item.id))
    && localizedAnnouncement(item, language).title.toLowerCase().includes(keyword))
  const bySubject = selected ? data.messages.filter(item => senderOf(item)?.id === selected.id) : []
  const title = detail ? (detail.kind === "drivers" ? labels.drivers : labels.details)
    : selected?.names[language] ?? labels.center
  const home = !detail && !selected

  function forward(next: () => void) {
    if (document.activeElement instanceof HTMLElement) focusStack.current.push(document.activeElement)
    next()
    requestAnimationFrame(() => backButton.current?.focus({ preventScroll: true }))
  }
  function back() {
    if (detail) setDetail(null)
    else setSubject(undefined)
    const target = focusStack.current.pop()
    requestAnimationFrame(() => {
      if (target?.isConnected) target.focus({ preventScroll: true })
      else backButton.current?.focus({ preventScroll: true })
    })
  }
  function enterSubject(item: MessageSubjectIdentity) {
    forward(() => setSubject(item))
  }
  function enterDetail(id: string, kind: Detail["kind"]) {
    forward(() => setDetail({ kind, id }))
  }
  const cardProps = { language, scope, close, onDetail: enterDetail, retainUnread }
  return <>
    <SheetHeader className="max-h-[55dvh] shrink-0 gap-2 overflow-y-auto px-[30px] pt-[30px] pb-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {!home && <Button size="icon-sm" variant="ghost" ref={backButton} aria-label={labels.back} onClick={back}><ChevronLeftIcon /></Button>}
        <SheetTitle className={cn("min-w-0 flex-1 wrap-anywhere", home && "sm:flex-none")}>{title}</SheetTitle>
        {home && <InputGroup className="order-last basis-full rounded-full sm:order-none sm:flex-1">
          <InputGroupAddon className="pe-0 text-muted-foreground"><SearchIcon className="size-4" /></InputGroupAddon>
          <InputGroupInput type="search" aria-label={text.search} placeholder={text.search} value={search}
            onChange={event => { setSearch(event.target.value); setRetained(new Set()) }} />
        </InputGroup>}
        <div className="flex items-center gap-3">
          {home && <MarkAll scope={scope} count={data.unread} language={language} onRead={() => setRetained(new Set())} />}
          <InboxClose />
        </div>
      </div>
      {home && <Subjects data={data} language={language} select={enterSubject} />}
    </SheetHeader>
    <div className="message-app-preview flex min-h-0 flex-1 flex-col">
      {/* Keep the two feeds mounted so returning restores each scroll position. */}
      <div ref={home ? feed : null} className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain", !home && "hidden")}>
        <div className="flex flex-col gap-3 px-[30px] pt-4 pb-[30px]">
          <ToggleGroup type="single" variant="quick" value={filter} onValueChange={value => { if (value) { setFilter(value); setRetained(new Set()) } }}>
            <ToggleGroupItem className="rounded-full" value="all">{text.all}</ToggleGroupItem>
            <ToggleGroupItem className="rounded-full" value="unread">{text.only} ({data.unread})</ToggleGroupItem>
          </ToggleGroup>
          {results.length ? results.map(item => <FleetCard key={item.id} {...cardProps} message={item} onSubject={enterSubject} />) : <Empty><EmptyTitle>{keyword ? text.noMatch : filter === "all" ? text.none : text.caughtUp}</EmptyTitle></Empty>}
        </div>
      </div>
      {selected && <div ref={!detail ? feed : null} className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain", detail && "hidden")}>
        <div className="flex flex-col gap-3 px-[30px] pt-4 pb-[30px]">
          {bySubject.map(item => <FleetCard key={item.id} {...cardProps} message={item} />)}
          {!bySubject.length && <Empty><EmptyTitle>{text.none}</EmptyTitle></Empty>}
        </div>
      </div>}
      {detail && <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-[30px] pt-4 pb-[30px]">
        {!current || (detail.kind === "drivers" && !current.system?.allowDriverDrill) ? <Empty><EmptyTitle>{data.withdrawnIds?.includes(detail.id) ? text.withdrawn : text.missing}</EmptyTitle></Empty>
          : detail.kind === "drivers" ? <DriverDetails scope={scope} message={current} language={language} /> : <FleetCard {...cardProps} message={current} expanded />}
      </div>}
    </div>
  </>
}
