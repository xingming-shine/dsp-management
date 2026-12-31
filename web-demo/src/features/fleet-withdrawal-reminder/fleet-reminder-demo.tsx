"use client"

import { Building2Icon, CircleCheckIcon, InfoIcon, PlayIcon, RotateCcwIcon } from "lucide-react"
import Link from "next/link"
import { useState } from "react"

import { useAppBreadcrumbs } from "@/components/layout/app-breadcrumb-context"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { demoLoginHomeHref } from "@/features/login/demo-navigation"
import { useOrganization } from "@/features/organizations/organization-context"
import { formatDate } from "@/lib/date-time"
import { mockSession } from "@/mocks/session"

import { getDeadline } from "./assessment"
import { reminderCopy, type ReminderLocale } from "./fleet-reminder-dialog"
import { ScenarioField } from "./scenario-field"
import { demoOutcomes, useFleetReminderDemo } from "./use-fleet-reminder-demo"

const breadcrumbItems = [{ label: "首页", href: "/" }, { label: "车队清退提醒原型" }]

export function FleetReminderDemo() {
  useAppBreadcrumbs(breadcrumbItems)
  const { organization, setOrganizationId } = useOrganization()
  const [locale, setLocale] = useState<ReminderLocale>("zh")
  const reminder = useFleetReminderDemo(locale)
  const selectedScenario = reminder.scenario
  const periodEnd = selectedScenario.result?.periodEnd
  const [statusTitle, statusDescription] = demoOutcomes[reminder.outcome]
  const StatusIcon = reminder.outcome === "shown" || reminder.outcome === "clear" ? CircleCheckIcon : InfoIcon

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 py-2 sm:py-5">
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">车队清退提醒</h1>
          <Badge variant="outline" size="md">交互原型</Badge>
        </div>
        <p className="text-sm text-muted-foreground">使用模拟周度评估，验证 Web 弹窗、车队切换和提醒频率。</p>
      </header>

      <div className="grid items-start gap-4 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Card>
          <CardHeader>
            <CardTitle>场景设置</CardTitle>
            <CardDescription>场景随车队保存，首页与评审页共用同一套样例。</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5">
            <FieldGroup className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="demo-fleet">模拟车队</FieldLabel>
                <Select value={organization.id} onValueChange={(id) => {
                  const fleet = mockSession.organizations.find((item) => item.id === id)
                  if (fleet && fleet.id !== organization.id) {
                    setOrganizationId(id)
                    reminder.check(fleet)
                  }
                }}>
                  <SelectTrigger id="demo-fleet" className="w-full"><Building2Icon /><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectGroup>{mockSession.organizations.map((fleet) => (
                      <SelectItem key={fleet.id} value={fleet.id}>{fleet.name}</SelectItem>
                    ))}</SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel htmlFor="demo-language">提醒语言</FieldLabel>
                <Select value={locale} onValueChange={(value: ReminderLocale) => setLocale(value)}>
                  <SelectTrigger id="demo-language" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="zh">简体中文</SelectItem>
                      <SelectItem value="en">English</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            </FieldGroup>
            <ScenarioField value={reminder.scenarioId} onChange={reminder.chooseScenario} />
            <div className="flex flex-wrap gap-2">
              {!selectedScenario.previouslyShown && (
                <Button onClick={() => reminder.check(organization, { preview: true })}>
                  <PlayIcon data-icon="inline-start" />预览提醒
                </Button>
              )}
              <Button variant={selectedScenario.previouslyShown ? "default" : "outline"} onClick={() => reminder.check(organization)}>
                按频率检查
              </Button>
              <Button variant="outline" asChild>
                <Link href={demoLoginHomeHref(organization.id)}>一键演示登录</Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>查询预览</CardTitle>
            <CardDescription>使用北京时间的业务日期。</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 text-sm">
              <dt className="text-muted-foreground">当前车队</dt><dd className="font-medium">{organization.name}</dd>
              <dt className="text-muted-foreground">业务日期</dt><dd className="tabular-nums">{formatDate(selectedScenario.date)}</dd>
              <dt className="text-muted-foreground">已发布考核周</dt>
              <dd className="tabular-nums">{selectedScenario.result?.assessmentWeek ?? "—"}</dd>
              <dt className="text-muted-foreground">统计结束日</dt>
              <dd className="tabular-nums">{periodEnd ? getDeadline(periodEnd) ? formatDate(periodEnd) : "日期无效" : "—"}</dd>
              <dt className="text-muted-foreground">提醒档位</dt>
              <dd>{selectedScenario.result?.overallCycle == null
                ? "—"
                : selectedScenario.result.overallCycle === 0
                  ? "0 周"
                  : reminderCopy.zh.duration(selectedScenario.result.overallCycle)}</dd>
            </dl>
            <Alert role="status">
              <StatusIcon aria-hidden="true" />
              <AlertTitle>{statusTitle}</AlertTitle>
              <AlertDescription>{statusDescription}</AlertDescription>
            </Alert>
            <Button
              variant="ghost"
              size="sm"
              className="self-start"
              onClick={reminder.clearExposure}
            >
              <RotateCcwIcon data-icon="inline-start" />清除当前车队的演示记录
            </Button>
          </CardContent>
        </Card>
      </div>

      {reminder.dialog}
    </div>
  )
}
