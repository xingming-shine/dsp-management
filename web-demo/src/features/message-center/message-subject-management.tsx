"use client"

import { useApplicationAction } from "./application-context"

import Image from "next/image"
import { useEffect, useRef, useState, type FormEvent } from "react"
import { ArrowDownIcon, ArrowUpIcon, GripVerticalIcon, PlusIcon } from "lucide-react"
import { toast } from "sonner"

import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { TableCell, TableHead, TableRow } from "@/components/ui/table"
import { SUBJECT_AVATAR_MAX_BYTES, SUBJECT_AVATAR_TYPES, type ManagedMessageSubject } from "./demo-types"
import { MessageManagementTable } from "./management-table"
import { MessageSubjectAvatar } from "./message-subject-avatar"

const subjectNameFields = [
  { key: "zh", label: "中文名称", lang: "zh-CN" },
  { key: "en", label: "英文名称", lang: "en" },
  { key: "es", label: "西班牙文名称", lang: "es" },
] as const

function SubjectEditor({ subject, onClose, onSaving }: {
  subject?: ManagedMessageSubject
  onClose: () => void
  onSaving: (saving: boolean) => void
}) {
  const runDemoAction = useApplicationAction()
  const [enabled, setEnabled] = useState(subject?.enabled ?? true)
  const [avatar, setAvatar] = useState(subject?.avatar)
  const [error, setError] = useState("")
  const [fileError, setFileError] = useState("")
  const [reading, setReading] = useState(false)
  const [saving, setSaving] = useState(false)
  const fileRead = useRef(0)
  const fileInput = useRef<HTMLInputElement>(null)
  const avatarPreview = avatar ?? subject?.defaultAvatar

  function selectAvatar(file: File | undefined) {
    if (!file) return
    const attempt = ++fileRead.current
    setReading(false)
    setFileError("")
    if (!SUBJECT_AVATAR_TYPES.some((type) => type === file.type)) {
      setFileError("请选择 JPG 或 PNG 图片。")
      return
    }
    if (file.size > SUBJECT_AVATAR_MAX_BYTES) {
      setFileError("头像大小不能超过 1 MB。")
      return
    }
    setReading(true)
    const reader = new FileReader()
    reader.onloadend = () => {
      if (attempt !== fileRead.current) return
      setReading(false)
      if (typeof reader.result === "string") setAvatar(reader.result)
      else setFileError("头像读取失败，请重新选择。")
    }
    reader.readAsDataURL(file)
  }

  function defaultAvatar() {
    fileRead.current++
    setAvatar(undefined)
    setFileError("")
    setReading(false)
    if (fileInput.current) fileInput.current.value = ""
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    setSaving(true)
    onSaving(true)
    setError("")
    try {
      await runDemoAction({
        action: "save-message-subject", id: subject?.id, enabled, avatar,
        names: Object.fromEntries(subjectNameFields.map(({ key }) => [key, fields.get(key)])),
      })
      toast.success(subject ? "消息主体已保存" : "消息主体已新增")
      onClose()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "暂时无法保存消息主体。")
    } finally {
      setSaving(false)
      onSaving(false)
    }
  }

  return <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
    <FieldGroup className="min-h-0 flex-1 overflow-y-auto px-[30px] py-[30px]">
      {subjectNameFields.map(({ key, label, lang }) => <Field key={key}>
        <FieldLabel htmlFor={`subject-name-${key}`}>{label}</FieldLabel>
        <Input id={`subject-name-${key}`} name={key} lang={lang} defaultValue={subject?.names[key]} required maxLength={64} />
      </Field>)}
      <Field data-invalid={Boolean(fileError)}>
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <FieldLabel htmlFor="subject-avatar">头像</FieldLabel>
          <FieldDescription id="subject-avatar-hint">支持 JPG、PNG，最大 1 MB。</FieldDescription>
        </div>
        <Input ref={fileInput} id="subject-avatar" type="file" accept={SUBJECT_AVATAR_TYPES.join(",")} className="sr-only" tabIndex={-1}
          aria-describedby="subject-avatar-hint" disabled={saving}
          onChange={(event) => {
            selectAvatar(event.target.files?.[0])
            event.target.value = ""
          }} />
        <div className="flex flex-wrap items-end gap-3">
          <Button type="button" variant="outline"
            className="relative size-20 flex-col gap-2 overflow-hidden border-dashed p-0"
            aria-label={avatarPreview ? "更换头像" : "上传头像"} aria-describedby="subject-avatar-hint"
            aria-invalid={Boolean(fileError)} disabled={saving || reading}
            onClick={() => fileInput.current?.click()}>
            {avatarPreview ? <>
              <Image src={avatarPreview} alt="" fill sizes="80px" unoptimized className="object-cover" />
              <span className="absolute inset-x-0 bottom-0 bg-popover/90 py-1">{reading ? "读取中…" : "更换头像"}</span>
            </> : <><PlusIcon aria-hidden="true" />{reading ? "读取中…" : "上传头像"}</>}
          </Button>
          {(avatar || fileError) && <Button type="button" variant="link" size="sm" disabled={saving || reading} onClick={defaultAvatar}>使用默认头像</Button>}
        </div>
        {fileError && <FieldError role="alert">{fileError}</FieldError>}
      </Field>
      {!subject && <Field>
        <FieldLabel htmlFor="subject-status">状态</FieldLabel>
        <Select value={enabled ? "enabled" : "disabled"} onValueChange={(value) => setEnabled(value === "enabled")}>
          <SelectTrigger id="subject-status" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent><SelectGroup><SelectItem value="enabled">启用</SelectItem><SelectItem value="disabled">禁用</SelectItem></SelectGroup></SelectContent>
        </Select>
      </Field>}
      {error && <FieldError role="alert">{error}</FieldError>}
    </FieldGroup>
    <SheetFooter className="shrink-0 flex-row flex-wrap justify-end border-t px-[30px] py-[18px]">
      <Button type="button" variant="outline" disabled={saving} onClick={onClose}>取消</Button>
      <Button type="submit" disabled={saving || reading || Boolean(fileError)}>{saving ? "保存中…" : "保存主体"}</Button>
    </SheetFooter>
  </form>
}

function SubjectOrderEditor({ subjects, onClose, onDirtyChange }: { subjects: ManagedMessageSubject[]; onClose: () => void; onDirtyChange: (dirty: boolean) => void }) {
  const runDemoAction = useApplicationAction()
  const [orderedIds, setOrderedIds] = useState(subjects.map(({ id }) => id))
  const [saving, setSaving] = useState(false)
  const draggedId = useRef<string | null>(null)
  const byId = new Map(subjects.map((subject) => [subject.id, subject]))
  const changed = orderedIds.some((id, index) => id !== subjects[index]?.id)
  useEffect(() => onDirtyChange(changed), [changed, onDirtyChange])

  function move(fromId: string, toId: string) {
    if (fromId === toId) return
    setOrderedIds((current) => {
      const from = current.indexOf(fromId)
      const to = current.indexOf(toId)
      if (from < 0 || to < 0) return current
      const next = [...current]
      next.splice(from, 1)
      next.splice(to, 0, fromId)
      return next
    })
  }

  async function save() {
    if (!changed || saving) return
    setSaving(true)
    try {
      await runDemoAction({ action: "reorder-message-subjects", orderedIds })
      toast.success("消息主体顺序已保存")
      onClose()
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "消息主体排序保存失败。")
    } finally {
      setSaving(false)
    }
  }

  return <div className="flex min-h-0 flex-1 flex-col">
    <div className="min-h-0 flex-1 overflow-y-auto px-[30px] py-[30px]">
      <ol className="flex flex-col gap-2" aria-label="消息主体展示顺序">
        {orderedIds.map((id, index) => {
          const subject = byId.get(id)
          if (!subject) return null
          return <li key={id} draggable={!saving}
            onDragStart={(event) => { draggedId.current = id; event.dataTransfer.setData("text/plain", id); event.dataTransfer.effectAllowed = "move" }}
            onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = "move" }}
            onDrop={(event) => { event.preventDefault(); move(event.dataTransfer.getData("text/plain") || draggedId.current || "", id); draggedId.current = null }}
            onDragEnd={() => { draggedId.current = null }}
            className="flex cursor-grab flex-wrap items-center gap-3 rounded-lg border p-3">
            <GripVerticalIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <span className="w-5 shrink-0 text-center text-sm tabular-nums text-muted-foreground">{index + 1}</span>
            <MessageSubjectAvatar name={subject.names.zh} src={subject.avatar ?? subject.defaultAvatar} size="default" className="after:hidden" />
            <span className="min-w-24 flex-1 text-sm">{subject.names.zh}</span>
            <Badge variant={subject.enabled ? "success" : "secondary"} size="sm">{subject.enabled ? "启用" : "禁用"}</Badge>
            <div className="flex items-center gap-1">
              <Button type="button" variant="outline" size="sm" disabled={saving || index === 0} onClick={() => move(id, orderedIds[index - 1])} aria-label={`上移${subject.names.zh}`}><ArrowUpIcon data-icon="inline-start" />上移</Button>
              <Button type="button" variant="outline" size="sm" disabled={saving || index === orderedIds.length - 1} onClick={() => move(id, orderedIds[index + 1])} aria-label={`下移${subject.names.zh}`}><ArrowDownIcon data-icon="inline-start" />下移</Button>
            </div>
          </li>
        })}
      </ol>
    </div>
    <SheetFooter className="shrink-0 flex-row flex-wrap justify-end border-t px-[30px] py-[18px]">
      <Button type="button" variant="outline" disabled={saving} onClick={onClose}>取消</Button>
      <Button type="button" disabled={saving || !changed} onClick={() => void save()}>{saving ? "保存中…" : "保存顺序"}</Button>
    </SheetFooter>
  </div>
}

export function MessageSubjectManagement({ data, error, reload }: { data?: ManagedMessageSubject[]; error?: string; reload: () => void }) {
  const runDemoAction = useApplicationAction()
  const [editing, setEditing] = useState<ManagedMessageSubject | null>()
  const [saving, setSaving] = useState(false)
  const [target, setTarget] = useState<ManagedMessageSubject>()
  const [updating, setUpdating] = useState(false)
  const [sorting, setSorting] = useState<ManagedMessageSubject[] | null>(null)
  const [sortDirty, setSortDirty] = useState(false)
  const active = data?.find(({ id }) => id === target?.id) ?? target

  function closeSorting() {
    setSorting(null)
    setSortDirty(false)
  }

  async function toggleSubject() {
    if (!active || updating) return
    const enabled = !active.enabled
    setUpdating(true)
    try {
      const result = await runDemoAction<{ affected: number }>({ action: "set-message-subject-enabled", id: active.id, enabled })
      toast.success(enabled ? (active.rules.length ? "主体已启用，请逐条启用所需系统消息" : "主体已启用，可用于后续人工消息")
        : `主体已禁用，关联的 ${result.affected} 条系统消息已禁用`)
      setTarget(undefined)
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "暂时无法更新主体状态。")
    } finally {
      setUpdating(false)
    }
  }

  return <>
    <MessageManagementTable
      label="消息主体列表" rows={data} error={error} reload={reload} columns={7}
      searchLabel="主体名称或 ID" searchText={(subject) => [subject.shortId, subject.id, ...Object.values(subject.names)].join(" ")}
      filter={{ label: "状态", allLabel: "全部状态", options: [{ value: "enabled", label: "启用" }, { value: "disabled", label: "禁用" }], valueOf: (subject) => subject.enabled ? "enabled" : "disabled" }}
      empty="暂无消息主体" className="min-w-[29rem] md:min-w-[54rem]"
      action={<div className="flex flex-wrap gap-2">
        <Button type="button" onClick={() => setEditing(null)}><PlusIcon data-icon="inline-start" />新增消息主体</Button>
        <Button type="button" variant="outline" disabled={!data?.length} onClick={() => { setSortDirty(false); setSorting(data ?? []) }}>调整顺序</Button>
      </div>}
      header={<>
        <TableHead className="w-16">头像</TableHead><TableHead className="w-28">主体 ID</TableHead>
        <TableHead>中文名称</TableHead><TableHead className="hidden md:table-cell">英文名称</TableHead><TableHead className="hidden md:table-cell">西班牙文名称</TableHead>
        <TableHead>状态</TableHead>
        <TableHead sticky="right" className="w-28 min-w-28 text-center">操作</TableHead>
      </>}
      renderRow={(subject) => <TableRow key={subject.id}>
        <TableCell className="w-16"><MessageSubjectAvatar name={subject.names.zh} src={subject.avatar ?? subject.defaultAvatar} size="default" className="after:hidden" /></TableCell>
        <TableCell className="w-28 tabular-nums">{subject.shortId}</TableCell>
        <TableCell className="whitespace-normal">{subject.names.zh}</TableCell>
        <TableCell lang="en" className="whitespace-normal hidden md:table-cell">{subject.names.en}</TableCell>
        <TableCell lang="es" className="whitespace-normal hidden md:table-cell">{subject.names.es}</TableCell>
        <TableCell><Badge variant={subject.enabled ? "success" : "secondary"} size="sm">{subject.enabled ? "启用" : "禁用"}</Badge></TableCell>
        <TableCell sticky="right" className="text-center"><div className="mx-auto flex w-fit gap-1">
          <Button size="xs" variant="link" aria-label={`编辑${subject.names.zh}`} onClick={() => setEditing(subject)}>编辑</Button>
          <Button size="xs" variant="link" aria-label={`${subject.enabled ? "禁用" : "启用"}${subject.names.zh}`} onClick={() => setTarget(subject)}>{subject.enabled ? "禁用" : "启用"}</Button>
        </div></TableCell>
      </TableRow>}
    />
    <Sheet open={sorting !== null} onOpenChange={(open) => { if (!open) { if (sortDirty) toast.info("请先保存或取消排序"); else closeSorting() } }}>
      <SheetContent className="data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
        <SheetHeader className="shrink-0 border-b px-[30px] py-[30px]">
          <SheetTitle>调整消息主体顺序</SheetTitle>
          <SheetDescription>拖动或使用上移、下移调整当前应用的主体顺序。App 顶部只展示已启用的主体，并沿用这里的先后顺序。</SheetDescription>
        </SheetHeader>
        {sorting && <SubjectOrderEditor subjects={sorting} onClose={closeSorting} onDirtyChange={setSortDirty} />}
      </SheetContent>
    </Sheet>
    <Sheet open={editing !== undefined} onOpenChange={(open) => { if (!open && !saving) setEditing(undefined) }}>
      <SheetContent className="data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
        <SheetHeader className="shrink-0 border-b px-[30px] py-[30px]">
          <SheetTitle>{editing ? "编辑消息主体" : "新增消息主体"}</SheetTitle>
          <SheetDescription>配置收件箱内显示的发送者名称和头像。</SheetDescription>
        </SheetHeader>
        {editing !== undefined && <SubjectEditor key={editing?.id ?? "new"} subject={editing ?? undefined} onClose={() => setEditing(undefined)} onSaving={setSaving} />}
      </SheetContent>
    </Sheet>
    <AlertDialog open={Boolean(active)} onOpenChange={(open) => { if (!open && !updating) setTarget(undefined) }}>
      {active && <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{active.enabled ? "禁用消息主体" : "启用消息主体"}</AlertDialogTitle>
          <AlertDialogDescription>{active.enabled
            ? `禁用「${active.names.zh}」后，其关联的 ${active.rules.length} 条系统消息都会被禁用，尚未发送的手机提醒将取消；${active.manualDraftCount} 条人工消息草稿将无法发布，历史消息仍可查看。`
            : active.rules.length
              ? `启用「${active.names.zh}」后，可到「系统消息」逐条启用所需消息；关联的人工消息草稿也可继续发布。`
              : `启用「${active.names.zh}」后，关联的人工消息草稿可继续发布。`}</AlertDialogDescription>
        </AlertDialogHeader>
        {active.enabled && active.rules.length > 0 && <ul aria-label="受影响的系统消息" className="grid max-h-48 gap-2 overflow-y-auto rounded-md border p-3 text-sm">
          {active.rules.map(({ kind, name }) => <li key={kind}>{name}</li>)}
        </ul>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={updating}>取消</AlertDialogCancel>
          <Button variant={active.enabled ? "destructive" : "default"} disabled={updating} onClick={() => void toggleSubject()}>{updating ? "处理中…" : active.enabled ? "确认禁用" : "确认启用"}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>}
    </AlertDialog>
  </>
}
