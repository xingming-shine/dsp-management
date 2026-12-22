import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent } from "react"

type Dock = { side: "left" | "right"; heightRatio: number; collapsed: boolean }
type Point = { x: number; y: number }
type Drag = { id: number; start: Point; origin: Point; moved: boolean }

const avatar = 64
const clearance = 12
const initial: Dock = { side: "right", heightRatio: 1, collapsed: false }

function readDock(key: string): Dock {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null")
    if ((saved?.side === "left" || saved?.side === "right") &&
      Number.isFinite(saved.heightRatio) && saved.heightRatio >= 0 && saved.heightRatio <= 1 &&
      typeof saved.collapsed === "boolean") return saved
  } catch {
    // Storage may be blocked or contain an invalid preference.
  }
  return initial
}

function clamp(n: number, low: number, high: number) {
  return Math.max(low, Math.min(n, high))
}

export function useAssistantDock(accountId: string) {
  const key = `dsp-assistant-dock:${accountId}`
  const [dock, setDock] = useState(() => readDock(key))
  const [area, setArea] = useState({ left: 0, top: 0, width: 0, height: 0 })
  const [position, setPosition] = useState<Point | null>(null)
  const drag = useRef<Drag | null>(null)
  const ignoreClick = useRef(false)

  // The sticky header follows the sidebar, including its hover expansion.
  const container = useCallback((node: HTMLDivElement | null) => {
    const header = node?.closest("header")
    if (!header) return
    const measure = () => {
      const rect = header.getBoundingClientRect()
      setArea({ left: rect.left, top: rect.bottom, width: document.documentElement.clientWidth, height: window.innerHeight })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(header)
    window.addEventListener("resize", measure)
    return () => {
      observer.disconnect()
      window.removeEventListener("resize", measure)
    }
  }, [])

  function save(next: Dock) {
    setDock(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      // Still allow moving and collapsing in memory.
    }
  }

  const margin = area.width >= 640 ? 24 : 16
  const left = area.left + margin
  const right = Math.max(left, area.width - margin - avatar)
  const top = area.top + margin
  const travel = Math.max(0, area.height - margin - avatar - top)
  const onLeft = dock.side === "left"
  const x = position?.x ?? (onLeft ? left : right)
  const y = position?.y ?? top + travel * dock.heightRatio

  function start(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || !event.isPrimary) return
    ignoreClick.current = false
    drag.current = { id: event.pointerId, start: { x: event.clientX, y: event.clientY }, origin: { x, y }, moved: false }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current
    if (!active || active.id !== event.pointerId) return
    const dx = event.clientX - active.start.x
    const dy = event.clientY - active.start.y
    if (!active.moved && Math.hypot(dx, dy) < 5) return
    active.moved = true
    setPosition({ x: clamp(active.origin.x + dx, left, right), y: clamp(active.origin.y + dy, top, top + travel) })
  }

  function finish(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current
    if (!active || active.id !== event.pointerId) return
    drag.current = null
    setPosition(null)
    ignoreClick.current = active.moved
    if (event.type !== "pointerup" || !active.moved) return
    const endX = active.origin.x + event.clientX - active.start.x
    const endY = active.origin.y + event.clientY - active.start.y
    save({ ...dock, side: endX < (left + right) / 2 ? "left" : "right",
      heightRatio: travel ? clamp((endY - top) / travel, 0, 1) : dock.heightRatio })
  }

  function nudge(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      save({ ...dock, side: event.key === "ArrowLeft" ? "left" : "right" })
    } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      save({ ...dock, heightRatio: clamp(dock.heightRatio + (event.key === "ArrowUp" ? -1 : 1) * 32 / (travel || 1), 0, 1) })
    } else return
    event.preventDefault()
  }

  const above = y - area.top
  const below = area.height - y - avatar
  const inward = x < (left + right) / 2 ? "right" : "left"
  const useSide = Math.max(above, below) < 560 + clearance * 2 &&
    area.width - area.left >= avatar + margin + 400 + clearance * 2
  return {
    container, onLeft, collapsed: dock.collapsed, dragging: !!position, ready: !!area.width,
    setCollapsed: (collapsed: boolean) => save({ ...dock, collapsed }),
    style: !area.width ? undefined : dock.collapsed ? { left: onLeft ? area.left : area.width - 20, top: y + (avatar - 48) / 2 } : { left: x, top: y },
    triggerProps: {
      onPointerDown: start, onPointerMove: move, onPointerUp: finish, onPointerCancel: finish,
      onLostPointerCapture: finish, onKeyDown: nudge,
      onClickCapture(event: React.MouseEvent<HTMLButtonElement>) {
        if (ignoreClick.current && event.detail) {
          event.preventDefault()
          event.stopPropagation()
        }
        ignoreClick.current = false
      },
    },
    panelProps: {
      side: useSide ? inward : above >= below ? "top" : "bottom",
      align: useSide ? "center" : onLeft ? "start" : "end",
      sideOffset: clearance,
      collisionPadding: { top: area.top + clearance, left: area.left + clearance, bottom: clearance, right: clearance },
    } as const,
  }
}
