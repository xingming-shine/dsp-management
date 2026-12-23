"use client"

import { useEffect, useEffectEvent, useRef } from "react"
import { toast } from "sonner"
import { runDemoAction } from "./demo-client"
import type { DemoInboxScope, InboxMessage } from "./demo-types"

// Only the active inbox feed is observed. The subject and home feeds can both
// remain mounted behind a detail view to preserve their scroll positions.
export function useVisibleMessages(scope: DemoInboxScope, messages: InboxMessage[], view: string | null, retain: (id: string) => void) {
  const feed = useRef<HTMLDivElement>(null)
  const reading = useRef(new Set<string>())
  // Keep each write pending through the server refresh, including when both
  // lists contain the same message. A later demo reset can reuse the ID.
  useEffect(() => {
    if (!reading.current.size) return
    const unread = new Set(messages.filter(item => !item.readAt).map(item => item.id))
    for (const id of reading.current) if (!unread.has(id)) reading.current.delete(id)
  }, [messages])

  const read = useEffectEvent((card: HTMLElement) => {
    const id = card.dataset.unreadSystem
    if (!id || reading.current.has(id)) return
    reading.current.add(id)
    retain(id)
    void runDemoAction({ ...scope, action: "read", messageId: id, revision: Number(card.dataset.revision) || undefined })
      .catch(error => {
        reading.current.delete(id)
        toast.error(String(error))
      })
  })

  useEffect(() => {
    const root = feed.current
    const sheet = root?.closest('[data-slot="sheet-content"]')
    if (!root || !sheet || view === null) return
    const started = new WeakSet<HTMLElement>()
    let frame = 0
    function check() {
      frame = 0
      if (!root || !sheet || document.hidden || !root.clientHeight ||
        sheet.getAttribute("data-state") !== "open" || sheet.closest('[aria-hidden="true"],[inert]')) return
      const area = root.getBoundingClientRect()
      const top = Math.max(0, area.top)
      const bottom = Math.min(window.innerHeight, area.bottom)
      if (bottom <= top) return
      for (const card of root.querySelectorAll<HTMLElement>("article[data-unread-system]")) {
        const box = card.getBoundingClientRect()
        if (!box.height || box.bottom <= top || box.top >= bottom || box.left < 0 || box.right > window.innerWidth) continue
        // A tall card must be seen at the top first, then at the bottom.
        if (box.height > area.height) {
          if (box.top >= top) started.add(card)
          if (!started.has(card)) continue
        } else if (box.top < top) continue
        if (box.bottom <= bottom) read(card)
      }
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(check)
    }
    const size = new ResizeObserver(schedule)
    size.observe(root)
    if (root.firstElementChild) size.observe(root.firstElementChild)
    const changes = new MutationObserver(schedule)
    changes.observe(root, { childList: true, subtree: true, attributeFilter: ["data-unread-system"] })
    changes.observe(sheet, { attributeFilter: ["aria-hidden", "inert"] })
    root.addEventListener("scroll", schedule, { passive: true })
    sheet.addEventListener("animationend", schedule)
    document.addEventListener("visibilitychange", schedule)
    schedule()
    return () => {
      cancelAnimationFrame(frame)
      changes.disconnect()
      size.disconnect()
      root.removeEventListener("scroll", schedule)
      sheet.removeEventListener("animationend", schedule)
      document.removeEventListener("visibilitychange", schedule)
    }
  }, [view])
  return feed
}
