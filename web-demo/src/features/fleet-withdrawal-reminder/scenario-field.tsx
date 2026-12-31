"use client"

import { useId } from "react"

import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select"
import { formatDate } from "@/lib/date-time"

import { scenarios, type Scenario, type ScenarioId } from "./demo-data"

const scenarioGroups: { label: string; ids: ScenarioId[] }[] = [
  { label: "提醒档位", ids: ["normal", "one", "two", "three"] },
  { label: "指标范围", ids: ["pickupOnly", "mixed", "long"] },
  { label: "1 周提醒去重", ids: ["samePeriod", "sameWeekNextYear"] },
  { label: "跨周与延期", ids: ["oneEnded", "twoEnded", "threePending", "newRelease"] },
  { label: "数据与异常", ids: ["missing", "riskWithoutDate", "missingWeek", "partial", "invalid", "unavailable"] },
]

export function ScenarioField({ value, onChange }: {
  value: ScenarioId
  onChange: (id: ScenarioId) => void
}) {
  const fieldId = useId()
  const { previouslyShown, result }: Scenario = scenarios[value]
  return (
    <Field>
      <FieldLabel htmlFor={fieldId}>评估场景</FieldLabel>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={fieldId} className="w-full"><SelectValue /></SelectTrigger>
        <SelectContent>
          {scenarioGroups.map(({ label, ids }) => (
            <SelectGroup key={label}>
              <SelectLabel>{label}</SelectLabel>
              {ids.map((id) => <SelectItem key={id} value={id}>{scenarios[id].label}</SelectItem>)}
            </SelectGroup>
          ))}
        </SelectContent>
      </Select>
      {previouslyShown && result?.periodEnd && (
        <FieldDescription>
          预设已提醒 {previouslyShown.assessmentWeek}（{formatDate(previouslyShown.periodEnd)}），
          本次为 {result.assessmentWeek}（{formatDate(result.periodEnd)}）。此场景单独保存记录。
        </FieldDescription>
      )}
    </Field>
  )
}
