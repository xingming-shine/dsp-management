"use client"

import { useEffect, useState } from "react"
import { demoRequest, MESSAGE_DEMO_UPDATED } from "./demo-client"

interface ViewState<T> {
  query: string
  data?: T
  error?: string
}

export function useDemoView<T>(query: string, live = false) {
  const [state, setState] = useState<ViewState<T>>({ query: "" })
  const [reload, setReload] = useState(0)

  useEffect(() => {
    if (!query) return
    let active = true
    let controller: AbortController | undefined
    const refresh = () => {
      controller?.abort()
      const request = new AbortController()
      controller = request
      demoRequest<T>(Object.fromEntries(new URLSearchParams(query)), undefined, request.signal)
        .then((data) => {
          if (active && !request.signal.aborted) setState({ query, data })
        })
        .catch((error: unknown) => {
          if (active && !request.signal.aborted) {
            setState({ query, error: error instanceof Error ? error.message : "暂时无法读取演示数据。" })
          }
        })
    }
    refresh()
    const interval = live ? window.setInterval(() => {
      if (document.visibilityState === "visible") refresh()
    }, 3000) : undefined
    if (live) {
      window.addEventListener("focus", refresh)
      window.addEventListener(MESSAGE_DEMO_UPDATED, refresh)
    }
    return () => {
      active = false
      controller?.abort()
      window.clearInterval(interval)
      window.removeEventListener("focus", refresh)
      window.removeEventListener(MESSAGE_DEMO_UPDATED, refresh)
    }
  }, [query, live, reload])

  const current = state.query === query ? state : undefined
  return { data: current?.data, error: current?.error, reload: () => setReload((value) => value + 1) }
}
