"use client"

import { useId } from "react"

import { Field, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select"

import { scenarios, type ScenarioId } from "./demo-data"

const scenarioGroups: { label: string; ids: ScenarioId[] }[] = [
  { label: "提醒档位", ids: ["normal", "one", "two", "three"] },
  { label: "跨周与延期", ids: ["oneEnded", "twoEnded", "threePending", "newRelease"] },
  { label: "数据与异常", ids: ["long", "missing", "legacy", "invalid", "unavailable"] },
]

export function ScenarioField({ value, onChange }: {
  value: ScenarioId
  onChange: (id: ScenarioId) => void
}) {
  const fieldId = useId()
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
    </Field>
  )
}
