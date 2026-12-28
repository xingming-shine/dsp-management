"use client"

import { createContext, useContext } from "react"
import { runDemoAction } from "./demo-client"
import { useDemoView } from "./use-demo-view"

export const ApplicationContext = createContext<string | null>(null)

export function useApplicationCode() {
  const code = useContext(ApplicationContext)
  if (!code) throw new Error("Missing message application")
  return code
}

export function useApplicationAction() {
  const code = useApplicationCode()
  return <T = unknown,>(body: Record<string, unknown>) => runDemoAction<T>(body, code)
}

export function useApplicationView<T>(query: string, live = false) {
  const code = useApplicationCode()
  return useDemoView<T>(query ? `${query}&appCode=${encodeURIComponent(code)}` : "", live)
}
