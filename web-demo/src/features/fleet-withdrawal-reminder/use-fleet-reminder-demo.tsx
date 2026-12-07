"use client"

import { useCallback, useState, useSyncExternalStore } from "react"

import { useProfile } from "@/features/auth/profile-context"
import type { OrganizationSummary } from "@/features/organizations/types"
import { useOrganization } from "@/features/organizations/organization-context"

import { countExposure, isReminder, reconcileExposure, wasAlreadyShown, type ReminderAssessment } from "./assessment"
import { getDemoAssessment, scenarios, type Scenario, type ScenarioId } from "./demo-data"
import { defaultFleetScenario, exposureKey, readExposure, readFleetScenario, saveExposure, saveFleetScenario, subscribeToFleetScenarios } from "./demo-store"
import { FleetReminderDialog, type ReminderLocale } from "./fleet-reminder-dialog"

export const demoOutcomes = {
  ready: ["等待查询", "可先预览弹窗，或按提醒频率检查。"],
  clear: ["本次无需提醒", "当前车队的评估周期为 0，页面照常使用。"],
  unavailable: ["查询失败", "原页面照常使用，本次未记录展示。"],
  invalid: ["关键字段不可用", "原页面照常使用，本次未记录展示。"],
  suppressed: ["本次不重复提醒", "已达到当前评估或业务日期的提醒频率。"],
  preview: ["已预览提醒", "预览可反复打开，不计入演示展示记录。"],
  shown: ["已展示并记账", "再次登录，或切回相同车队，可检查去重结果。"],
  reset: ["已清除演示记录", "当前车队的演示频率已重置。"],
} as const

type Outcome = keyof typeof demoOutcomes

type VisibleReminder = {
  assessment: ReminderAssessment
  businessDate: string
  fleet: OrganizationSummary
  key?: string
  focusTarget: HTMLElement | null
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
  const [latestOutcome, setLatestOutcome] = useState<{ fleetId: string; value: Outcome }>()
  const [visible, setVisible] = useState<VisibleReminder | null>(null)

  const check = useCallback((
    fleet: OrganizationSummary,
    options: { preview?: boolean; focusTarget?: HTMLElement | null } = {},
  ) => {
    const input = scenarios[readFleetScenario(fleet.id)]
    const assessment = getDemoAssessment(fleet.id, input)
    function finish(value: Outcome) {
      setLatestOutcome({ fleetId: fleet.id, value })
    }

    setVisible(null)
    if (!assessment) return finish("unavailable")

    const validReminder = isReminder(assessment)
    if (!validReminder && assessment.overallCycle !== 0) return finish("invalid")

    const key = options.preview ? undefined : exposureKey(accountId, fleet.id)
    const record = key ? reconcileExposure(readExposure(key), assessment, input.date) : undefined
    if (key && record) saveExposure(key, record)
    if (!validReminder) return finish("clear")
    if (record && wasAlreadyShown(record, assessment)) return finish("suppressed")

    const focused = document.activeElement
    const focusTarget = options.focusTarget !== undefined
      ? options.focusTarget
      : focused instanceof HTMLElement && focused !== document.body ? focused : null

    finish(options.preview ? "preview" : "ready")
    setVisible({ assessment, businessDate: input.date, fleet, key, focusTarget })
  }, [accountId])

  function recordVisible(reminder: VisibleReminder) {
    if (!reminder.key) return

    const { key, assessment, businessDate } = reminder
    const record = reconcileExposure(readExposure(key), assessment, businessDate)
    saveExposure(key, countExposure(record, assessment, businessDate))
    setLatestOutcome({ fleetId: reminder.fleet.id, value: "shown" })
  }

  function dismiss(reminder: VisibleReminder, restoreFocus: boolean) {
    setVisible(null)
    if (restoreFocus) {
      requestAnimationFrame(() => {
        const target = reminder.focusTarget
        const fallback = document.getElementById("main")
        if (target?.isConnected && target.getClientRects().length > 0) {
          target.focus({ preventScroll: true })
        } else {
          fallback?.focus({ preventScroll: true })
        }
      })
    }
  }

  const dialog = visible?.fleet.id === fleetId ? (
    <FleetReminderDialog
      assessment={visible.assessment}
      businessDate={visible.businessDate}
      fleetId={visible.fleet.id}
      fleetName={visible.fleet.name}
      locale={locale}
      onDismiss={(restoreFocus) => dismiss(visible, restoreFocus)}
      onShown={() => recordVisible(visible)}
    />
  ) : null

  return {
    scenarioId,
    scenario,
    outcome: latestOutcome?.fleetId === fleetId ? latestOutcome.value : "ready",
    chooseScenario(id: ScenarioId) {
      saveFleetScenario(fleetId, id)
      setLatestOutcome({ fleetId, value: "ready" })
    },
    clearExposure() {
      saveExposure(exposureKey(accountId, fleetId), {})
      setLatestOutcome({ fleetId, value: "reset" })
    },
    check,
    dialog,
  }
}
