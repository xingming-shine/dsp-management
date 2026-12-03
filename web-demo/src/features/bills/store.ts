"use client"

import { useSyncExternalStore } from "react"
import { historicalBillsState, initialBillsState } from "./mock-data"
import type { BillsState } from "./model"

// Deliberately matches the existing finance prototypes: client navigation keeps
// data; a full reload restores fixtures. Files never leave the browser.
let state = initialBillsState
const listeners = new Set<() => void>()
function subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } }
// The date-based scenario is added after hydration so the first render matches the static HTML.
export function useBills() { return useSyncExternalStore(subscribe, () => state, () => historicalBillsState) }
export function updateBills(update: (current: BillsState) => BillsState) {
  state = update(state)
  listeners.forEach((listener) => listener())
}
