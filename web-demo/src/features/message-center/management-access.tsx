"use client"

import { createContext, useContext, type ReactNode } from "react"
import { systemNavigation } from "@/config/navigation"
import { mockSession } from "@/mocks/session"
import type { ManagedApplication } from "./message-applications"
import { MESSAGE_DEMO_ENABLED } from "./demo-types"
import { useDemoView } from "./use-demo-view"

type ManagementAccess = {
  permissions: boolean
  applications: ManagedApplication[]
  feedback: boolean
  exportFeedback: boolean
  exportRecipients: boolean
}

function useSystemNavigation() {
  const view = useDemoView<ManagementAccess>(MESSAGE_DEMO_ENABLED ? "view=management-access" : "", true)
  const access = view.data
  const systemItems = systemNavigation.children?.filter(item => {
    if (item.id === "message-settings") return access?.applications.length
    if (item.id === "user-feedback") return access?.feedback
    if (item.id === "system-permissions" && MESSAGE_DEMO_ENABLED) return access?.permissions
    return mockSession.isSystemAdmin
  }) ?? []
  return { ...view, systemItems, systemHref: systemItems[0]?.href }
}

const ManagementContext = createContext<ReturnType<typeof useSystemNavigation> | null>(null)

export function ManagementAccessProvider({ children }: { children: ReactNode }) {
  const value = useSystemNavigation()
  return <ManagementContext.Provider value={value}>{children}</ManagementContext.Provider>
}

export function useManagementAccess() {
  const value = useContext(ManagementContext)
  if (!value) throw new Error("Missing ManagementAccessProvider")
  return value
}
