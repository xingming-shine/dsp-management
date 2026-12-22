"use client"

import { useEffect, useState } from "react"
import { ArrowDownIcon } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Bubble, BubbleContent } from "@/components/ui/bubble"
import { Empty, EmptyTitle } from "@/components/ui/empty"
import { Marker, MarkerContent } from "@/components/ui/marker"
import { Message, MessageContent, MessageHeader } from "@/components/ui/message"
import {
  MessageScroller, MessageScrollerButton, MessageScrollerContent, MessageScrollerItem,
  MessageScrollerProvider, MessageScrollerViewport, useMessageScroller,
} from "@/components/ui/message-scroller"
import { SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { useTimezone } from "@/features/preferences/timezone-store"
import { formatDate, formatTime } from "@/lib/date-time"
import { fleetName } from "./demo-client"
import type { DemoCatalog, FeedbackEntry } from "./demo-types"
import { DemoViewError } from "./message-inbox"

export function Highlight({ text, term }: { text: string; term: string }) {
  if (!term) return text
  const parts = text.split(new RegExp("(" + term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "gi"))
  return parts.map((part, index) => index % 2
    ? <mark key={index} className="rounded-sm bg-brand-selected text-brand-ink">{part}</mark>
    : part)
}

function Portrait({ user, large }: { user?: FeedbackEntry; large?: boolean }) {
  const src = user ? user.avatar : "/gofo-ai-assistant.png"
  const initials = user?.userName.split(/\s+/).map(part => part[0]).slice(0, 2).join("").toUpperCase()
  return <Avatar size={large ? "lg" : "default"} aria-hidden="true">
    {src && <AvatarImage alt="" src={src} />}
    <AvatarFallback>{initials || "AI"}</AvatarFallback>
  </Avatar>
}

type ConversationProps = {
  selected: FeedbackEntry
  entries: FeedbackEntry[]
  catalog: DemoCatalog
  keyword: string
}

export function FeedbackConversation(props: ConversationProps & { error?: string; reload: () => void }) {
  const { selected, entries, catalog, error, reload } = props
  return <>
    <SheetHeader className="shrink-0 gap-5 border-b p-[30px] pb-5">
      <SheetTitle>用户反馈详情</SheetTitle>
      <div className="flex items-center gap-3">
        <Portrait user={selected} large />
        <div className="min-w-0">
          <p className="font-medium wrap-anywhere">{selected.userName}</p>
          <SheetDescription className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs tabular-nums">
            <span>用户ID {selected.userId}</span>
            <span>DSP 车队 {fleetName(catalog, selected.organizationId)}</span>
            {!error && <span>近六个月对话次数 {entries.length}</span>}
          </SheetDescription>
        </div>
      </div>
    </SheetHeader>
    {error ? <DemoViewError error={error} onRetry={reload} /> : !entries.length
      ? <Empty><EmptyTitle>暂无可查看的对话</EmptyTitle></Empty>
      : <MessageScrollerProvider autoScroll><ConversationLog {...props} /></MessageScrollerProvider>}
  </>
}

const batch = 12

function ConversationLog({ entries, selected, catalog, keyword }: ConversationProps) {
  const timeZone = useTimezone()
  const { scrollToMessage } = useMessageScroller()
  const [target] = useState(() => keyword || entries[0].id !== selected.id ? selected.id : undefined)
  const [first, setFirst] = useState(() => entries[Math.min(entries.length - 1,
    Math.max(batch - 1, entries.findIndex(entry => entry.id === target) + 3))].id)
  const end = entries.findIndex(entry => entry.id === first)
  const visible = end < 0 ? entries : entries.slice(0, end + 1)
  const [seen, setSeen] = useState(entries[0].id)
  const unread = seen !== entries[0].id
  const messages = visible.slice().reverse().flatMap(entry => [
    { entry, ai: false, time: entry.createdAt },
    { entry, ai: true, time: entry.answeredAt },
  ]).sort((a, b) => a.time.localeCompare(b.time))

  useEffect(() => {
    if (!target) return
    const frame = requestAnimationFrame(() => scrollToMessage(target, { align: "center", behavior: "instant" }))
    return () => cancelAnimationFrame(frame)
  }, [target, scrollToMessage])

  return <MessageScroller>
    <MessageScrollerViewport aria-label="用户与 GOFO AI 助手的对话" preserveScrollOnPrepend onScroll={event => {
      const view = event.currentTarget
      if (view.scrollTop < 48 && end >= 0 && end < entries.length - 1) {
        setFirst(entries[Math.min(end + batch, entries.length - 1)].id)
      }
      if (view.scrollHeight - view.scrollTop - view.clientHeight < 10) setSeen(entries[0].id)
    }}>
      <MessageScrollerContent className="gap-5 p-[30px] pt-5">
        {messages.map(({ entry, ai, time }, index) => {
          const day = formatDate(time, { timeZone })
          const newDay = !index || day !== formatDate(messages[index - 1].time, { timeZone })
          const id = ai ? entry.id + "-reply" : entry.id
          return <MessageScrollerItem messageId={id} key={id}>
            {newDay && <Marker variant="separator" className="mb-5 text-xs tabular-nums"><MarkerContent>{day}</MarkerContent></Marker>}
            <Message align={ai ? "end" : "start"}>
              <Portrait user={ai ? undefined : entry} />
              <MessageContent className="gap-1.5">
                <MessageHeader className="flex-wrap gap-x-2 gap-y-1 px-0">
                  {ai ? "GOFO AI 助手" : <>{entry.userName}<span>{entry.source} · {fleetName(catalog, entry.organizationId)}</span></>}
                  <time dateTime={time} className="tabular-nums">{formatTime(time, { timeZone, includeSeconds: false })}</time>
                </MessageHeader>
                <Bubble variant={!ai ? "muted" : entry.answer === null ? "destructive" : "tinted"}>
                  <BubbleContent className="wrap-anywhere whitespace-pre-wrap">
                    {ai ? entry.answer ?? "系统回复失败" : <Highlight text={entry.question} term={keyword} />}
                  </BubbleContent>
                </Bubble>
              </MessageContent>
            </Message>
          </MessageScrollerItem>
        })}
      </MessageScrollerContent>
    </MessageScrollerViewport>
    <MessageScrollerButton size="sm" variant="outline" aria-label="跳到最新消息">
      <ArrowDownIcon data-icon="inline-start" />{unread ? "有新消息" : "回到最新"}
    </MessageScrollerButton>
  </MessageScroller>
}
