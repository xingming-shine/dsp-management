"use client"

import Image from "next/image"
import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { ChevronLeftIcon, ChevronRightIcon, SendIcon, XIcon } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Bubble, BubbleContent } from "@/components/ui/bubble"
import { Button } from "@/components/ui/button"
import { Message, MessageContent } from "@/components/ui/message"
import { MessageScroller, MessageScrollerButton, MessageScrollerContent, MessageScrollerItem, MessageScrollerProvider, MessageScrollerViewport } from "@/components/ui/message-scroller"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"
import { Textarea } from "@/components/ui/textarea"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"
import { mockSession } from "@/mocks/session"
import { runDemoAction } from "./demo-client"
import type { AnnouncementLocale, DemoInboxScope } from "./demo-types"
import { useAssistantDock } from "./use-assistant-dock"

const words = {
  zh: {
    collapse: "收起助手入口", expand: "展开助手入口",
    title: "GOFO AI 助手", greeting: "今天想查什么？", note: "演示模式 · 回答使用示例数据",
    input: "请输入您的问题或建议", send: "发送", retry: "对话未同步，点击重试", close: "关闭",
    suggestions: ["查运单", "看今日异常", "怎么处理问题件"],
    tracking: "示例运单 GOFO12345678\n派送中，包裹已交给派送司机。可在任务页搜索运单号，查看最新轨迹。",
    exceptions: "今日派送异常 · 示例\n待核实 3 件，待补充凭证 2 件。请在问题件列表优先处理即将超时的记录。",
    issues: "问题件处理步骤\n1. 在问题件列表打开对应运单。\n2. 核对异常原因和处理时限。\n3. 按要求上传凭证并提交。",
    claims: "请打开「财务结算 → 理赔申诉查询」，按申诉工单号查找。",
    fallback: "感谢您的反馈。您也可以问我「查运单」「看今日异常」或「怎么处理问题件」。",
  },
  en: {
    collapse: "Collapse assistant", expand: "Expand assistant",
    title: "GOFO AI Assistant", greeting: "What would you like to check?", note: "Demo mode · Answers use sample data",
    input: "Ask a question or share feedback", send: "Send", retry: "Chat not synced. Click to retry.", close: "Close",
    suggestions: ["Track a parcel", "View today’s exceptions", "How do I handle a problem case?"],
    tracking: "Sample waybill GOFO12345678\nOut for delivery. The parcel is with the driver. Search by waybill number in Tasks for the latest scan.",
    exceptions: "Today’s delivery exceptions · Sample\n3 cases to verify and 2 awaiting evidence. Start with cases nearing their deadline.",
    issues: "How to handle a problem case\n1. Open the waybill in Problem cases.\n2. Check the reason and deadline.\n3. Upload the evidence and submit.",
    claims: "Open Claim appeals under Finance and search by appeal ID.",
    fallback: "Thank you for your feedback. You can also ask about tracking, delivery exceptions or problem cases.",
  },
  es: {
    collapse: "Contraer asistente", expand: "Expandir asistente",
    title: "Asistente de IA de GOFO", greeting: "¿Qué quieres consultar?", note: "Modo de demostración · Datos de ejemplo",
    input: "Escribe una pregunta o sugerencia", send: "Enviar", retry: "Chat sin sincronizar. Reintentar", close: "Cerrar",
    suggestions: ["Rastrear un paquete", "Ver las incidencias de hoy", "¿Cómo gestiono una incidencia?"],
    tracking: "Guía de ejemplo GOFO12345678\nEn reparto. El repartidor tiene el paquete. Busca la guía en Tareas para ver el último registro.",
    exceptions: "Incidencias de hoy · Ejemplo\n3 por verificar y 2 pendientes de comprobantes. Revisa primero las que estén por vencer.",
    issues: "Cómo gestionar una incidencia\n1. Abre la guía en Incidencias.\n2. Revisa el motivo y el plazo.\n3. Carga los comprobantes y envíalos.",
    claims: "Abre las apelaciones en Finanzas y busca por número de apelación.",
    fallback: "Gracias por tus comentarios. También puedes preguntar por el seguimiento de paquetes y las incidencias de reparto.",
  },
}

function reply(question: string, language: AnnouncementLocale) {
  const t = words[language]
  if (/申诉|理赔|claim|appeal|apelaci/i.test(question)) return t.claims
  if (/今日异常|异常|exception|incidencias de hoy/i.test(question)) return t.exceptions
  if (/问题件|problem case|incidencia/i.test(question)) return t.issues
  if (/运单|快递|包裹|GOFO\d+|tracking|waybill|parcel|track|paquete|guía/i.test(question)) return t.tracking
  return t.fallback
}

type Turn = { id: string; sentAt: string; question: string; answer: string }
type AssistantProps = { scope: Extract<DemoInboxScope, {viewer: "dsp"}>; language: AnnouncementLocale; hidden: boolean }

// In-memory per tab. A fleet switch remounts the popover, including during a request.
type Conversation = { draft: string; turns: Turn[]; failed: Turn[] }
const empty: Conversation = { draft: "", turns: [], failed: [] }
const conversations = new Map<string, Conversation>()
const pending = new Map<string, { scope: AssistantProps["scope"]; turn: Turn }>()
const waiting = new Set<string>()
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

function keyFor(scope: AssistantProps["scope"]) {
  return JSON.stringify([scope.accountId ?? mockSession.user.id, scope.organizationId])
}

function update(key: string, change: Partial<Conversation>) {
  conversations.set(key, { ...(conversations.get(key) ?? empty), ...change })
  listeners.forEach(listener => listener())
}

async function sync(scope: AssistantProps["scope"], turn: Turn) {
  if (waiting.has(turn.id)) return
  waiting.add(turn.id)
  const key = keyFor(scope)
  try {
    await runDemoAction({ action: "feedback", source: "Web", ...scope, ...turn })
    pending.delete(turn.id)
  } catch {
    pending.set(turn.id, { scope, turn })
  } finally {
    waiting.delete(turn.id)
    const failed = Array.from(pending.values()).filter(item => keyFor(item.scope) === key)
    update(key, { failed: failed.map(item => item.turn) })
  }
}

export function FleetAssistant({ scope, language, hidden }: AssistantProps) {
  const t = words[language]
  const { container, ...dock } = useAssistantDock(scope.accountId ?? mockSession.user.id)
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const key = keyFor(scope)
  const accountId = scope.accountId ?? mockSession.user.id
  const { draft, turns, failed } = useSyncExternalStore(subscribe, () => conversations.get(key) ?? empty, () => empty)
  const input = useRef<HTMLTextAreaElement>(null)

  function setDraft(draft: string) { update(key, { draft }) }
  function retry() { failed.forEach(turn => void sync(scope, turn)) }
  useEffect(() => {
    function retryAccount() {
      for (const item of pending.values()) {
        if ((item.scope.accountId ?? mockSession.user.id) === accountId) void sync(item.scope, item.turn)
      }
    }
    window.addEventListener("online", retryAccount)
    return () => window.removeEventListener("online", retryAccount)
  }, [accountId])
  function send(value: string) {
    const question = value.trim()
    if (!question) return
    const turn = { id: crypto.randomUUID(), sentAt: new Date().toISOString(), question, answer: reply(question, language) }
    update(key, { turns: [...turns, turn] })
    if (value === draft) setDraft("")
    input.current?.focus()
    void sync(scope, turn)
  }
  function toggleDock() {
    setOpen(false)
    dock.setCollapsed(!dock.collapsed)
    requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }))
  }
  if (hidden) return null
  return <Popover open={open} onOpenChange={next => { setOpen(next); if (next) retry() }}>
    <div ref={container} style={dock.style} className={cn("group/dock fixed", !dock.ready && "invisible",
      !dock.dragging && "motion-safe:transition-[left] motion-safe:duration-150")}>
      {dock.collapsed ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button ref={trigger} variant="ghost" aria-label={t.expand} onClick={toggleDock}
              className={cn("h-12 w-5 rounded-none border-0 bg-muted p-0 text-muted-foreground shadow-md hover:text-brand",
                dock.onLeft ? "rounded-r-full" : "rounded-l-full")}>
              {dock.onLeft ? <ChevronRightIcon /> : <ChevronLeftIcon />}
            </Button>
          </TooltipTrigger>
          <TooltipContent side={dock.onLeft ? "right" : "left"}>{t.expand}</TooltipContent>
        </Tooltip>
      ) : <>
        <PopoverTrigger asChild>
          <Button ref={trigger} variant="ghost" aria-label={t.title} {...dock.triggerProps}
            className="size-16 cursor-grab touch-none overflow-hidden rounded-full border-0 bg-card p-0 shadow-lg active:cursor-grabbing">
            <Image draggable={false} src="/gofo-ai-assistant.png" alt="" width={64} height={64} className="pointer-events-none size-full object-cover" />
          </Button>
        </PopoverTrigger>
        {!dock.dragging && <Tooltip>
          <TooltipTrigger asChild>
            <Button size="icon-xs" variant="ghost" aria-label={t.collapse} onClick={toggleDock}
              className={cn("invisible absolute -top-1 rounded-full group-hover/dock:visible group-focus-within/dock:visible [@media(hover:none)]:visible",
                dock.onLeft ? "-left-2" : "-right-2")}>
              {dock.onLeft ? <ChevronLeftIcon /> : <ChevronRightIcon />}
            </Button>
          </TooltipTrigger>
          <TooltipContent>{t.collapse}</TooltipContent>
        </Tooltip>}
      </>}
    </div>
    <PopoverContent {...dock.panelProps} lang={language}
      aria-label={t.title} onInteractOutside={event => event.preventDefault()}
      onOpenAutoFocus={event => { event.preventDefault(); input.current?.focus() }}
      className="h-[min(560px,var(--radix-popover-content-available-height))] w-[min(400px,calc(100vw-32px),var(--radix-popover-content-available-width))] gap-0 overflow-hidden rounded-2xl p-0">
      <div className="flex items-center gap-2 border-b px-4 py-3">
        <Avatar><AvatarImage alt="" src="/gofo-ai-assistant.png" /><AvatarFallback>AI</AvatarFallback></Avatar>
        <PopoverTitle className="me-auto">{t.title}</PopoverTitle>
        <Button size="icon-sm" variant="ghost" aria-label={t.close} onClick={() => setOpen(false)}><XIcon /></Button>
      </div>
      <MessageScrollerProvider autoScroll>
        <MessageScroller>
          <MessageScrollerViewport>
            <MessageScrollerContent className="gap-4 p-4">
              <div className="my-auto flex flex-col items-center gap-2">
                <Image src="/gofo-ai-assistant.png" alt="" width={88} height={88} className="rounded-full" />
                <p className="text-center text-lg font-medium">{t.greeting}</p>
                <p className="mb-3 text-center text-xs text-muted-foreground">{t.note}</p>
                {t.suggestions.map(title => <Button key={title} variant="outline" className="h-auto min-h-9 w-full max-w-64 whitespace-normal" onClick={() => send(title)}>{title}</Button>)}
              </div>
              {turns.map(turn => <MessageScrollerItem key={turn.id} messageId={turn.id} className="flex flex-col gap-3">
                <Message align="end"><MessageContent><Bubble variant="tinted"><BubbleContent className="whitespace-pre-wrap wrap-anywhere">{turn.question}</BubbleContent></Bubble></MessageContent></Message>
                <Message align="start">
                  <Avatar><AvatarImage alt="" src="/gofo-ai-assistant.png" /><AvatarFallback>AI</AvatarFallback></Avatar>
                  <MessageContent><Bubble><BubbleContent className="whitespace-pre-wrap wrap-anywhere">{turn.answer}</BubbleContent></Bubble></MessageContent>
                </Message>
              </MessageScrollerItem>)}
            </MessageScrollerContent>
          </MessageScrollerViewport>
          <MessageScrollerButton />
        </MessageScroller>
      </MessageScrollerProvider>
      {failed.length > 0 && <Button size="sm" variant="link" onClick={retry}>{t.retry}</Button>}
      <form className="flex items-end gap-2 border-t p-3" onSubmit={event => { event.preventDefault(); send(draft) }}>
        <Textarea ref={input} value={draft} maxLength={600} rows={1} className="max-h-28 min-h-9 resize-none" aria-label={t.input} placeholder={t.input}
          onChange={event => setDraft(event.target.value)}
          onKeyDown={event => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              send(draft)
            }
          }} />
        <Button type="submit" aria-label={t.send} disabled={!draft.trim()} className="size-9 p-0"><SendIcon /></Button>
      </form>
    </PopoverContent>
  </Popover>
}
