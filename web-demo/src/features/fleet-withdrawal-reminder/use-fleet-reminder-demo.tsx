"use client"

import { useCallback, useEffect, useState, useSyncExternalStore } from "react"

import { useProfile } from "@/features/auth/profile-context"
import type { OrganizationSummary } from "@/features/organizations/types"
import { useOrganization } from "@/features/organizations/organization-context"

import { countExposure, isReminder, reconcileExposure, wasAlreadyShown, type ReminderAssessment } from "./assessment"
import { scenarios, type Scenario, type ScenarioId } from "./demo-data"
import { defaultFleetScenario, exposureKey, readExposure, readFleetScenario, saveExposure, saveFleetScenario, subscribeToFleetScenarios } from "./demo-store"
import { FleetReminderDialog, type ReminderLocale } from "./fleet-reminder-dialog"

export const demoOutcomes = {
  ready: ["等待查询", "点击「按频率检查」，验证当前车队是否会收到提醒。"],
  preset: ["等待验证", "点击「按频率检查」验证预设记录。清除演示记录后可以重新验证。"],
  clear: ["本次无需提醒", "8 项提醒指标均未触发提醒，本次不记录展示。"],
  unavailable: ["查询失败", "原页面照常使用，本次未记录展示。"],
  invalid: ["关键字段不可用", "考核周号或统计结束日缺失或无效，保留原展示记录。"],
  conflict: ["考核期信息不一致", "同一统计结束日对应不同周号，保留原展示记录。"],
  stale: ["已忽略较早的评估", "当前记录对应更新的考核期。清除演示记录后可重新检查早期样例。"],
  suppressed: ["本次不重复提醒", "已达到当前考核期或业务日期的提醒频率。"],
  preview: ["已预览提醒", "预览可反复打开，不计入演示展示记录。"],
  shown: ["已展示并记账", "再次登录，或切回相同车队，可检查去重结果。"],
  reset: ["已清除演示记录", "当前车队的演示频率已重置，去重场景恢复预设记录。"],
} as const

type Outcome = keyof typeof demoOutcomes

type ReminderRequest = {
  assessment: ReminderAssessment
  businessDate: string
  fleet: OrganizationSummary
  accountId: string
  scenarioId: ScenarioId
  preview?: boolean
  focusTarget?: HTMLElement | null
}

export function useFleetReminderDemo(locale: ReminderLocale) {
  const { user } = useProfile()
  const { organization } = useOrganization()
  const fleetId = organization.id
  const accountId = user.id
  const scenarioId = useSyncExternalStore(
    subscribeToFleetScenarios,
    () => readFleetScenario(fleetId),
    () => defaultFleetScenario(fleetId),
  )
  const scenario: Scenario = scenarios[scenarioId]
  const [latestOutcome, setLatestOutcome] = useState<{ fleetId: string; scenarioId: ScenarioId; value: Outcome }>()
  const [request, setRequest] = useState<ReminderRequest | null>(null)
  const [visible, setVisible] = useState<{ request: ReminderRequest; onShown: () => void } | null>(null)

  const check = useCallback((
    fleet: OrganizationSummary,
    options: { preview?: boolean; focusTarget?: HTMLElement | null } = {},
  ) => {
    const id = readFleetScenario(fleet.id)
    const { result, date } = scenarios[id]
    setVisible(null)
    if (!result || !isReminder(result)) {
      setRequest(null)
      const value = !result ? "unavailable" : result.overallCycle === 0 ? "clear" : "invalid"
      setLatestOutcome({ fleetId: fleet.id, scenarioId: id, value })
      return
    }

    const focused = document.activeElement
    const focusTarget = options.focusTarget !== undefined
      ? options.focusTarget
      : focused instanceof HTMLElement && focused !== document.body ? focused : null
    setRequest({ assessment: result, businessDate: date, accountId, fleet, scenarioId: id, preview: options.preview, focusTarget })
  }, [accountId])

  const active = request?.fleet.id === fleetId && request.accountId === accountId && request.scenarioId === scenarioId
    ? request : null

  useEffect(() => {
    if (!active) return
    const { assessment, businessDate, preview } = active
    const finish = (value: Outcome) => setLatestOutcome({ fleetId, scenarioId, value })
    const key = exposureKey(accountId, fleetId, scenarioId)
    let cancelled = false
    let release: (() => void) | undefined

    // Serialize the final check across tabs until the dialog actually opens.
    const display = async () => {
      if (cancelled || readFleetScenario(fleetId) !== scenarioId) return
      if (preview) {
        setVisible({ request: active, onShown: () => finish("preview") })
        return
      }
      const previous = readExposure(key, scenario.previouslyShown)
      const record = reconcileExposure(previous, assessment, businessDate)
      if (typeof record === "string") {
        setRequest(null)
        return finish(record)
      }
      if (wasAlreadyShown(record, assessment)) {
        saveExposure(key, record)
        setRequest(null)
        return finish("suppressed")
      }
      await new Promise<void>((resolve) => {
        release = resolve
        setVisible({
          request: active,
          onShown() {
            if (cancelled || !release) return
            saveExposure(key, countExposure(record, assessment, businessDate))
            finish("shown")
            release()
            release = undefined
          },
        })
      })
    }

    if (!active.preview && navigator.locks) {
      void navigator.locks.request(key, display)
    } else {
      void Promise.resolve().then(display)
    }
    return () => {
      cancelled = true
      release?.()
    }
  }, [accountId, active, fleetId, scenario, scenarioId])

  function dismiss(restoreFocus: boolean) {
    const target = active?.focusTarget
    setVisible(null)
    setRequest(null)
    if (restoreFocus) {
      requestAnimationFrame(() => {
        if (target?.isConnected && target.getClientRects().length > 0) target.focus({ preventScroll: true })
        else document.getElementById("main")?.focus({ preventScroll: true })
      })
    }
  }

  const initialOutcome = scenario.previouslyShown ? "preset" : "ready"
  const dialog = active && visible?.request === active ? (
    <FleetReminderDialog
      assessment={active.assessment}
      businessDate={active.businessDate}
      fleetId={fleetId}
      fleetName={active.fleet.name}
      locale={locale}
      onDismiss={dismiss}
      onShown={visible.onShown}
    />
  ) : null

  return {
    scenarioId,
    scenario,
    outcome: latestOutcome?.fleetId === fleetId && latestOutcome.scenarioId === scenarioId ? latestOutcome.value : initialOutcome,
    chooseScenario(id: ScenarioId) {
      setRequest(null)
      saveFleetScenario(fleetId, id)
      setLatestOutcome(undefined)
    },
    check,
    clearExposure() {
      const ids = Object.keys(scenarios) as ScenarioId[]
      const keys = new Set(ids.map((id) => exposureKey(accountId, fleetId, id)))
      for (const key of keys) saveExposure(key, {})
      setLatestOutcome({ fleetId, scenarioId, value: "reset" })
    },
    dialog,
  }
}
