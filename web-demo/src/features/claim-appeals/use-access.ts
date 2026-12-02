"use client"

import { useSyncExternalStore } from "react"
import { mockSession } from "@/mocks/session"
import { initialRolePolicies, readSavedRolePolicies, ROLE_POLICY_STORAGE_KEY } from "@/features/system-management/role-policy-data"
import { claimAppealAccess } from "./access"

const storageKeys = [ROLE_POLICY_STORAGE_KEY, "dsp-system-permissions-demo-v6", "dsp-system-permissions-demo-v5", "dsp-system-permissions-demo-v4", "dsp-system-permissions-demo-v3", "dsp-system-permissions-demo-v2", "dsp-system-permissions-demo-v1"]
const roleId = `role-${mockSession.user.role}`

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback)
  window.addEventListener("dsp-role-policies-updated", callback)
  return () => {
    window.removeEventListener("storage", callback)
    window.removeEventListener("dsp-role-policies-updated", callback)
  }
}

function getSnapshot() {
  for (const key of storageKeys) {
    const value = window.localStorage.getItem(key)
    if (value !== null) return `${key}:${value}`
  }
  return ""
}

function getServerSnapshot() { return "" }

export function useClaimAppealAccess() {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
  const policies = snapshot ? readSavedRolePolicies() : initialRolePolicies
  const policy = policies?.[roleId]
  return claimAppealAccess(policy?.web.login ? policy.web.grants : [])
}
