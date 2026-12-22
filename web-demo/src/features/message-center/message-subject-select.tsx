"use client"

import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import type { ManagedMessageSubject } from "./demo-types"
import { MessageSubjectAvatar } from "./message-subject-avatar"

export function MessageSubjectSelect({ id, subjects, value, onValueChange, disableInactive = false }: {
  id: string
  subjects: ManagedMessageSubject[]
  value: string
  onValueChange: (value: string) => void
  disableInactive?: boolean
}) {
  return (
    <Select value={value} onValueChange={onValueChange}>
      <SelectTrigger id={id} className="w-full *:data-[slot=select-value]:min-w-0">
        <SelectValue placeholder="选择发送者" />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {subjects.map(({ id, names, avatar, defaultAvatar, enabled }) => (
            <SelectItem key={id} value={id} textValue={names.zh} disabled={disableInactive && !enabled}>
              <MessageSubjectAvatar name={names.zh} src={avatar ?? defaultAvatar} className="after:hidden" />
              <span className="truncate">{names.zh}{enabled ? "" : "（已禁用）"}</span>
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}
