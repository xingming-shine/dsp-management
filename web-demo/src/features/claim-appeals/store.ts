"use client"

import { useEffect, useSyncExternalStore } from "react"
import { historicalAppealState, initialAppealState, refreshMockEpssAppeals, type AppealState } from "./model"

// Prototype-only EPSS fixture. Navigation retains edits; a full reload restores samples.
let state = initialAppealState
const emptyAppealState: AppealState = { appeals: [] }
const listeners = new Set<() => void>()
function subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } }
function subscribeNoop() { return () => {} }
function getEmptyAppealState() { return emptyAppealState }
function getAppealState() { return state }
function getHistoricalAppealState() { return historicalAppealState }
export function useClaimAppeals(enabled = true) {
  const snapshot = useSyncExternalStore(enabled ? subscribe : subscribeNoop, enabled ? getAppealState : getEmptyAppealState, enabled ? getHistoricalAppealState : getEmptyAppealState)
  useEffect(() => {
    if (!enabled) return
    const sync = () => updateClaimAppeals((current) => refreshMockEpssAppeals(current, new Date().toISOString()))
    sync()
    const timer = window.setInterval(sync, 60_000)
    return () => window.clearInterval(timer)
  }, [enabled])
  return snapshot
}
export function updateClaimAppeals(update: (current: AppealState) => AppealState) {
  const next = update(state)
  if (next === state) return
  state = next
  listeners.forEach((listener) => listener())
}
