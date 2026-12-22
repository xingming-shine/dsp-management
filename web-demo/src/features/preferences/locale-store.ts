"use client"

import { useSyncExternalStore } from "react"
import { mockSession } from "@/mocks/session"
import type { SupportedLocale } from "./types"

let locale = mockSession.preferences.locale
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function useLocale() {
  return useSyncExternalStore(subscribe, () => locale, () => mockSession.preferences.locale)
}

export function setLocale(value: SupportedLocale) {
  locale = value
  listeners.forEach((listener) => listener())
}
