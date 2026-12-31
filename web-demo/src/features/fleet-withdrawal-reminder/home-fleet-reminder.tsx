"use client"

import { BellIcon, ChevronDownIcon } from "lucide-react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { useEffect } from "react"

import { Button } from "@/components/ui/button"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { demoLoginHomeHref } from "@/features/login/demo-navigation"
import { useOrganization } from "@/features/organizations/organization-context"

import { ScenarioField } from "./scenario-field"
import { demoOutcomes, useFleetReminderDemo } from "./use-fleet-reminder-demo"

const activeOverlay = '[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"], [role="menu"][data-state="open"], [data-slot="select-content"][data-state="open"]'

export function HomeFleetReminder() {
  const { organization, organizationReady } = useOrganization()
  const params = useSearchParams()
  const source = params.get("fleetReminder")
  const requestedFleet = params.get("org")
  const reminder = useFleetReminderDemo("zh")
  const { check } = reminder

  useEffect(() => {
    if (!organizationReady || (source !== "login" && source !== "switch")) return
    if (source === "switch" && requestedFleet !== organization.id) return

    let frame = 0
    function checkWhenVisible() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const url = new URL(window.location.href)
        if (url.pathname !== "/" || url.searchParams.get("fleetReminder") !== source ||
            url.searchParams.get("org") !== requestedFleet) return
        if (document.visibilityState !== "visible" || document.querySelector(activeOverlay)) return

        observer.disconnect()
        url.searchParams.delete("fleetReminder")
        window.history.replaceState(null, "", url)
        check(organization, source === "login" ? { focusTarget: null } : undefined)
      })
    }

    const observer = new MutationObserver(checkWhenVisible)
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["data-state"] })
    document.addEventListener("visibilitychange", checkWhenVisible)
    checkWhenVisible()

    return () => {
      observer.disconnect()
      document.removeEventListener("visibilitychange", checkWhenVisible)
      cancelAnimationFrame(frame)
    }
  }, [check, organization, organizationReady, requestedFleet, source])

  const [title, description] = demoOutcomes[reminder.outcome]

  return (
    <>
      <Collapsible>
        <CollapsibleTrigger asChild>
          <Button variant="outline" className="group w-full justify-start">
            <BellIcon data-icon="inline-start" />
            车队清退提醒演示
            <ChevronDownIcon data-icon="inline-end" className="ms-auto transition-transform group-aria-expanded:rotate-180 motion-reduce:transition-none" />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="flex flex-col gap-3 pt-3">
          <ScenarioField value={reminder.scenarioId} onChange={reminder.chooseScenario} />
          <p className="text-xs text-muted-foreground">该场景随当前车队保存，用于登录和切车队后的自动检查。</p>
          <div className="flex flex-wrap gap-2">
            {!reminder.scenario.previouslyShown && (
              <Button size="sm" variant="secondary" onClick={() => check(organization, { preview: true })}>预览提醒</Button>
            )}
            <Button size="sm" variant="outline" onClick={() => check(organization)}>按频率检查</Button>
          </div>
          {reminder.outcome !== "ready" && (
            <div role="status" className="flex flex-col gap-0.5 text-xs">
              <p className="font-medium">{title}</p>
              <p className="text-muted-foreground">{description}</p>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="link" asChild>
              <Link href={demoLoginHomeHref(organization.id)} replace>一键演示登录</Link>
            </Button>
            <Button size="sm" variant="ghost" onClick={reminder.clearExposure}>清除本车队演示记录</Button>
            <Button size="sm" variant="link" asChild>
              <Link href="/demo/fleet-withdrawal-reminder">完整评审页</Link>
            </Button>
          </div>
        </CollapsibleContent>
      </Collapsible>
      {reminder.dialog}
    </>
  )
}
