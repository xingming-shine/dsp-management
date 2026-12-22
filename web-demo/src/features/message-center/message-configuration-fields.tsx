"use client"

import { useId } from "react"
import { Checkbox } from "@/components/ui/checkbox"
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { TabsList, TabsTrigger } from "@/components/ui/tabs"
import { readSavedRolePolicies, roleCatalog, type Role } from "@/features/system-management/role-policy-data"
import { announcementLanguageLabels } from "./announcement-content"
import { announcementLocales, type AnnouncementLocale } from "./demo-types"

export function availableMessageRoles() {
  const policies = readSavedRolePolicies()
  return roleCatalog.filter(({ id }) => Boolean(policies?.[id]))
}

export function MessageRoleFields({ options, values, onChange }: {
  options: Role[]
  values: string[]
  onChange: (ids: string[]) => void
}) {
  const groupId = useId()
  const all = options.length > 0 && options.every(({ id }) => values.includes(id))
  return <FieldSet>
    <FieldLegend variant="label">目标角色</FieldLegend>
    <FieldGroup className="gap-3">
      {options.length > 1 && <Field orientation="horizontal">
        <Checkbox id={groupId + "-all"} checked={all || (values.some((id) => options.some((item) => item.id === id)) ? "indeterminate" : false)}
          onCheckedChange={(checked) => onChange(checked === true ? options.map(({ id }) => id) : [])} />
        <FieldLabel htmlFor={groupId + "-all"}>全选</FieldLabel>
      </Field>}
      <div className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(13rem,1fr))]">
        {options.map(({ id, name }) => <Field key={id} orientation="horizontal" className="min-w-0">
          <Checkbox id={groupId + "-" + id} checked={values.includes(id)}
            onCheckedChange={(checked) => onChange(checked === true ? [...values, id] : values.filter((value) => value !== id))} />
          <FieldLabel htmlFor={groupId + "-" + id} className="min-w-0 wrap-anywhere">{name}</FieldLabel>
        </Field>)}
      </div>
      {!options.length && <FieldDescription>请先在系统权限中配置 DSP 角色。</FieldDescription>}
    </FieldGroup>
  </FieldSet>
}

export function MessageLanguageTabs({ incomplete, disabled }: { incomplete?: AnnouncementLocale[]; disabled?: boolean }) {
  return <div className="max-w-full overflow-x-auto overflow-y-hidden pb-1.5">
    <TabsList variant="line" aria-label="消息语言">
      {announcementLocales.map((language) => <TabsTrigger key={language} value={language} disabled={disabled}>
        <span lang={language}>{announcementLanguageLabels[language]}</span>
        {incomplete?.includes(language) && <span className="text-xs text-destructive">待补齐</span>}
      </TabsTrigger>)}
    </TabsList>
  </div>
}
