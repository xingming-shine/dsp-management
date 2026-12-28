"use client"

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
import { ChevronDownIcon, DownloadIcon, PlusIcon } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Alert, AlertAction, AlertTitle } from "@/components/ui/alert"
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet, FieldTitle } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { TableCell, TableHead, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { DmsOrgTreePicker, DmsOrgTreeView } from "@/features/system-management/dms-org-tree-picker"
import { invalidDspIds, loadDemoDmsOrgTree, scopeDmsOrgTree, type DmsOrgSnapshot } from "@/features/system-management/dms-org-tree-demo"
import { roleCatalog, type Role } from "@/features/system-management/role-policy-data"
import { useTimezone } from "@/features/preferences/timezone-store"
import { formatDateTime } from "@/lib/date-time"
import { downloadAnnouncementReceipts, fleetName } from "./demo-client"
import { MESSAGE_BODY_MAX_LENGTH, MESSAGE_TITLE_MAX_LENGTH, announcementLocales, REST_DO_NOT_DISTURB_DESCRIPTION, type AnnouncedMessage, type AnnouncementAudience, type AnnouncementContent, type AnnouncementDocument, type AnnouncementDraft, type AnnouncementLocale, type AnnouncementTargetScope, type AnnouncementVersion, type DemoCatalog, type ManagedMessageSubject, type ManualMessageRow } from "./demo-types"
import { announcementDocument, announcementVersionComplete, announcementVersions, firstIncompleteAnnouncementLanguage, localizedAnnouncement, summarizeAnnouncement, trimAnnouncementDocument } from "./announcement-content"
import { AppPreview, MessageAppPreview } from "./message-app-preview"
import { AnnouncementRichTextEditor } from "./announcement-rich-text-editor"
import { availableMessageRoles, MessageLanguageTabs, MessageRoleFields } from "./message-configuration-fields"
import { MessageManagementTable } from "./management-table"
import { MessageSubjectAvatar } from "./message-subject-avatar"
import { MessageSubjectSelect } from "./message-subject-select"
import { DEFAULT_MANUAL_SUBJECT_ID } from "./system-message-catalog"
import { useManagementAccess } from "./management-access"
import { useApplicationCode, useApplicationAction, useApplicationView } from "./application-context"

const statuses = { draft: "草稿", published: "已发布", withdrawn: "已撤回" }
const historyActions = { published: "发布", updated: "更新通知", withdrawn: "撤回" }
const bodyLengthError = `消息内容最多允许 ${MESSAGE_BODY_MAX_LENGTH} 个字符。`
const announcementSheet = "data-[side=right]:w-full data-[side=right]:sm:max-w-none data-[side=right]:lg:w-3/4"
const announcementSheetHeader = "shrink-0 border-b px-[30px] py-4"
const announcementSheetBody = "grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_clamp(22rem,42%,452px)] lg:overflow-hidden"
const announcementPreviewPane = "min-w-0 border-t px-[30px] py-[30px] lg:overflow-y-auto lg:border-t-0 lg:border-l"
const announcementDetailFields = "grid grid-cols-2 gap-4 *:flex *:flex-col *:gap-1.5"
type TranslationIssue = { language: AnnouncementLocale; field: "title" | "body"; message: string }

function fixedAnnouncementTargets(audience: AnnouncementAudience) {
  return audience.organizationIds ?? (audience.organizationId ? [audience.organizationId] : [])
}

function announcementTargetLabel(audience: AnnouncementAudience, catalog: DemoCatalog) {
  return audience.targetScope === "all" ? "全网" : fixedAnnouncementTargets(audience).map((id) => fleetName(catalog, id)).join("、")
}

function AnnouncementTargetTree({ organizationIds }: { organizationIds: string[] }) {
  const [open, setOpen] = useState(false)
  const [snapshot, setSnapshot] = useState<DmsOrgSnapshot | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!open || snapshot || failed) return
    let current = true
    void loadDemoDmsOrgTree().then((tree) => {
      if (current) setSnapshot(tree)
    }).catch(() => {
      if (current) setFailed(true)
    })
    return () => { current = false }
  }, [open, snapshot, failed])

  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogTrigger asChild>
      <Button type="button" variant="link" size="xs" aria-label={`${organizationIds.length} 个 DSP，查看组织树`}>
        {organizationIds.length} 个 DSP
      </Button>
    </DialogTrigger>
    <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col overflow-y-auto px-[30px] py-[30px] sm:max-w-lg"
      onEscapeKeyDown={(event) => {
        event.preventDefault()
        event.stopImmediatePropagation()
        setOpen(false)
      }}>
      <DialogHeader>
        <DialogTitle>目标 DSP 组织树</DialogTitle>
        <DialogDescription>已选 {organizationIds.length} 个 DSP</DialogDescription>
      </DialogHeader>
      {snapshot ? <DmsOrgTreeView snapshot={snapshot} selected={organizationIds} label="已选 DSP 组织树" emptyLabel="未选择 DSP" />
        : failed ? <Alert variant="destructive">
          <AlertTitle>暂时无法加载组织树</AlertTitle>
          <AlertAction><Button type="button" variant="outline" size="xs" onClick={() => setFailed(false)}>重试</Button></AlertAction>
        </Alert>
          : <p role="status" className="text-muted-foreground">正在加载组织树…</p>}
    </DialogContent>
  </Dialog>
}

function AnnouncementAudienceSummary({ publication, showTargetTree = false, children }: {
  publication: AnnouncedMessage
  showTargetTree?: boolean
  children?: ReactNode
}) {
  const { subject } = publication
  const targets = fixedAnnouncementTargets(publication)
  return <dl className={announcementDetailFields}>
    <div><dt className="text-muted-foreground">消息主体</dt><dd className="flex items-center gap-2">
      {subject && <MessageSubjectAvatar name={subject.names.zh} src={subject.avatar} />}
      <span className="wrap-anywhere">{subject?.names.zh ?? "—"}</span>
    </dd></div>
    <div><dt className="text-muted-foreground">休息免打扰</dt><dd>{publication.delayDuringRest ? "开启" : "关闭"}</dd></div>
    <div>
      <dt className="text-muted-foreground">目标 DSP</dt>
      <dd>{publication.targetScope === "all" ? "全网" : showTargetTree && targets.length
        ? <AnnouncementTargetTree organizationIds={targets} /> : `${targets.length} 个 DSP`}</dd>
    </div>
    <div><dt className="text-muted-foreground">目标角色</dt><dd>{publication.roles.map(({ name }) => name).join("、")}</dd></div>
    {children}
  </dl>
}

function missingTranslationIssue(content: AnnouncementContent): TranslationIssue | undefined {
  const language = firstIncompleteAnnouncementLanguage(content)
  if (!language) return
  return announcementVersions(content)[language]?.title.trim()
    ? { language, field: "body", message: "请填写消息内容或插入图片。" }
    : { language, field: "title", message: "请填写消息标题。" }
}

function editableVersion(version?: AnnouncementVersion) {
  return { title: version?.title ?? "", richText: announcementDocument(version) }
}

function draftVersion(content: { title: string; richText: AnnouncementDocument }): AnnouncementVersion {
  const richText = trimAnnouncementDocument(content.richText)
  return { title: content.title, richText, ...summarizeAnnouncement(richText) }
}

function AnnouncementEditor({ catalog, subjects, roles, draft, publication, preferredLanguage = "zh", validateForPublish, onSaved }: {
  catalog: DemoCatalog
  subjects: ManagedMessageSubject[]
  roles: Role[]
  draft?: AnnouncementDraft
  publication?: AnnouncedMessage
  preferredLanguage?: AnnouncementLocale
  validateForPublish?: boolean
  onSaved: () => void
}) {
  const runDemoAction = useApplicationAction()
  const initial = publication ?? draft
  const [targetScope, setTargetScope] = useState<AnnouncementTargetScope>(draft?.targetScope ?? "selected")
  const [organizationIds, setOrganizationIds] = useState(() => draft ? fixedAnnouncementTargets(draft) : [])
  const [roleIds, setRoleIds] = useState(draft?.roleIds ?? (draft ? ["role-manager"] : []))
  const [subjectId, setSubjectId] = useState(draft?.subjectId ?? DEFAULT_MANUAL_SUBJECT_ID)
  const [delayDuringRest, setDelayDuringRest] = useState(draft?.delayDuringRest ?? false)
  const [language, setLanguage] = useState<AnnouncementLocale>(() => initial ? firstIncompleteAnnouncementLanguage(initial) ?? preferredLanguage : preferredLanguage)
  const [versions, setVersions] = useState(() => {
    const content = announcementVersions(initial)
    return { zh: editableVersion(content.zh), en: editableVersion(content.en), es: editableVersion(content.es) }
  })
  const [pending, setPending] = useState(false)
  const [reading, setReading] = useState(false)
  const [error, setError] = useState("")
  const [validationIssue, setValidationIssue] = useState(() => validateForPublish && draft ? missingTranslationIssue(draft) : undefined)
  const editorPanel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!validationIssue) return
    const frame = requestAnimationFrame(() => {
      const selector = validationIssue.field === "title" ? "input[name=title]" : "[contenteditable=true]"
      editorPanel.current?.querySelector<HTMLElement>(selector)?.focus()
    })
    return () => cancelAnimationFrame(frame)
  }, [validationIssue])
  const [treeOpen, setTreeOpen] = useState(false)
  const [treeRequest, setTreeRequest] = useState(0)
  const [orgTree, setOrgTree] = useState<{ snapshot: DmsOrgSnapshot | null; syncing: boolean; error: boolean }>({
    snapshot: null, syncing: true, error: false,
  })
  useEffect(() => {
    if (publication || targetScope === "all") return
    let current = true
    void loadDemoDmsOrgTree().then((snapshot) => {
      if (!current) return
      setOrgTree({ snapshot: scopeDmsOrgTree(snapshot, catalog.fleets.map(({ id }) => id)), syncing: false, error: false })
    }).catch(() => {
      if (current) setOrgTree((state) => ({ ...state, syncing: false, error: true }))
    })
    return () => { current = false }
  }, [catalog.fleets, publication, targetScope, treeRequest])

  const recipientRoles = roleIds.filter((id) => roles.some((role) => role.id === id))
  const invalidOrganizations = invalidDspIds(organizationIds, orgTree.snapshot)
  const targetReady = targetScope === "all" || (!orgTree.syncing && !orgTree.error && organizationIds.length > 0 && !invalidOrganizations.length)
  const audienceReady = targetReady && recipientRoles.length > 0 && subjects.some((item) => item.id === subjectId)

  const translations = { zh: draftVersion(versions.zh), en: draftVersion(versions.en), es: draftVersion(versions.es) }
  const incomplete = announcementLocales.filter((key) => !announcementVersionComplete(translations[key]))
  const hasContent = announcementLocales.some((key) => Boolean(translations[key].title.trim() || translations[key].format))
  const content = translations[language]
  const chosenSubject = subjects.find(({ id }) => id === subjectId)
  const previewSubject = publication?.subject ?? (chosenSubject && {
    ...chosenSubject, avatar: chosenSubject.avatar ?? chosenSubject.defaultAvatar,
  })

  function updateVersion(change: Partial<typeof versions.zh>) {
    setVersions((previous) => ({ ...previous, [language]: { ...previous[language], ...change } }))
    if (validationIssue?.language === language) setValidationIssue(undefined)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || reading || (!publication && (!hasContent || !audienceReady))) return
    for (const key of announcementLocales) {
      const version = translations[key]
      // Keep older long titles editable without truncating them on load.
      if (version.title.length > MESSAGE_TITLE_MAX_LENGTH) {
        setLanguage(key)
        setValidationIssue({ language: key, field: "title", message: `消息标题最多允许 ${MESSAGE_TITLE_MAX_LENGTH} 个字符。` })
        return
      }
      const issue = publication && !version.title.trim()
        ? { field: "title" as const, message: "请填写消息标题。" }
        : publication && !version.format
          ? { field: "body" as const, message: "请填写消息内容或插入图片。" }
          : version.body.length > MESSAGE_BODY_MAX_LENGTH
            ? { field: "body" as const, message: bodyLengthError }
            : undefined
      if (issue) {
        setLanguage(key)
        setValidationIssue({ language: key, ...issue })
        return
      }
    }
    setPending(true)
    setError("")
    try {
      if (publication) {
        await runDemoAction({ action: "update-announcement", id: publication.id, revision: publication.revision, translations })
        toast.success("消息更新已提交")
      } else {
        await runDemoAction({
          action: "save-announcement", id: draft?.id, targetScope, roleIds: recipientRoles,
          ...(targetScope === "selected" && { organizationIds }),
          subjectId, delayDuringRest, translations,
        })
        toast.success("消息草稿已保存")
      }
      onSaved()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "暂时无法保存消息。")
    } finally {
      setPending(false)
    }
  }

  return <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
    <div className={announcementSheetBody}>
      <FieldGroup className="min-w-0 px-[30px] py-[30px] lg:overflow-y-auto">
        {publication ? <AnnouncementAudienceSummary publication={publication} /> : <>
          <Field className="sm:max-w-72">
            <FieldLabel htmlFor="announcement-subject">消息主体</FieldLabel>
            <MessageSubjectSelect id="announcement-subject" subjects={subjects} value={subjectId} onValueChange={setSubjectId} disableInactive />
          </Field>
          <div className="flex flex-col items-start gap-2">
            <Field orientation="horizontal" className="w-auto">
              <FieldLabel htmlFor="announcement-rest">休息免打扰</FieldLabel>
              <Switch id="announcement-rest" aria-describedby="announcement-rest-hint" checked={delayDuringRest} onCheckedChange={setDelayDuringRest} />
            </Field>
            <FieldDescription id="announcement-rest-hint">{REST_DO_NOT_DISTURB_DESCRIPTION}</FieldDescription>
          </div>
          <FieldSet>
            <FieldLegend variant="label">发送范围</FieldLegend>
            <RadioGroup aria-label="发送范围" value={targetScope} disabled={pending}
              onValueChange={(value) => {
                const scope = value as AnnouncementTargetScope
                setTargetScope(scope)
                if (scope === "selected") setTreeOpen(true)
              }} className="flex flex-wrap gap-x-6 gap-y-2">
              <Field orientation="horizontal" className="w-auto">
                <RadioGroupItem value="all" id="announcement-scope-all" />
                <FieldLabel htmlFor="announcement-scope-all">全网</FieldLabel>
              </Field>
              <Field orientation="horizontal" className="w-auto">
                <RadioGroupItem value="selected" id="announcement-scope-selected" />
                <FieldLabel htmlFor="announcement-scope-selected">指定 DSP</FieldLabel>
              </Field>
            </RadioGroup>
          </FieldSet>
          {targetScope === "selected" && <Field>
            <FieldLabel htmlFor="announcement-dsp-tree">目标 DSP</FieldLabel>
            <Collapsible open={treeOpen} onOpenChange={setTreeOpen} className="flex flex-col gap-3">
              <CollapsibleTrigger asChild>
                <Button id="announcement-dsp-tree" type="button" variant="outline" className="w-full justify-between">
                  {organizationIds.length ? `已选 ${organizationIds.length - invalidOrganizations.length} 个有效 DSP` : "选择 DSP 车队"}
                  <ChevronDownIcon data-icon="inline-end" />
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <DmsOrgTreePicker snapshot={orgTree.snapshot} syncing={orgTree.syncing} syncError={orgTree.error}
                  purpose="发送范围" selected={organizationIds} onChange={setOrganizationIds} onSync={() => {
                    setOrgTree((state) => ({ ...state, syncing: true, error: false }))
                    setTreeRequest((request) => request + 1)
                  }} />
              </CollapsibleContent>
            </Collapsible>
            {orgTree.snapshot && invalidOrganizations.length > 0 && <FieldError>请展开组织树并移除无效的 DSP。</FieldError>}
          </Field>}
          <MessageRoleFields options={roles} values={roleIds} onChange={setRoleIds} />
        </>}
        <Tabs value={language} onValueChange={(value) => { if (!reading && !pending) setLanguage(value as AnnouncementLocale) }}>
          <MessageLanguageTabs incomplete={incomplete} disabled={reading || pending} />
          <TabsContent key={language} value={language} ref={editorPanel} className="flex flex-col gap-4 pt-2">
            <Field data-invalid={validationIssue?.language === language && validationIssue.field === "title"}>
              <FieldLabel htmlFor="announcement-title">消息标题</FieldLabel>
              <Input id="announcement-title" name="title" lang={language} value={versions[language].title}
                aria-invalid={validationIssue?.language === language && validationIssue.field === "title"}
                onChange={(event) => updateVersion({ title: event.target.value })} maxLength={MESSAGE_TITLE_MAX_LENGTH} />
              {validationIssue?.language === language && validationIssue.field === "title" && <FieldError>{validationIssue.message}</FieldError>}
            </Field>
            <Field>
              <FieldTitle>消息内容</FieldTitle>
              <AnnouncementRichTextEditor initial={versions[language].richText} language={language}
                autoFocus={validationIssue?.language === language && validationIssue.field === "body"}
                onChange={(richText) => updateVersion({ richText })} onReading={setReading} />
              {validationIssue?.language === language && validationIssue.field === "body" ? <FieldError>{validationIssue.message}</FieldError>
                : content.body.length > MESSAGE_BODY_MAX_LENGTH && <FieldError>{bodyLengthError}</FieldError>}
            </Field>
          </TabsContent>
        </Tabs>
        {error && <FieldError>{error}</FieldError>}
      </FieldGroup>
      <div className={announcementPreviewPane}>
        <AppPreview>
          <MessageAppPreview content={content} subject={previewSubject} language={language} publishedAt={publication?.createdAt} />
        </AppPreview>
      </div>
    </div>
    <SheetFooter className="shrink-0 flex-row flex-wrap justify-end border-t px-[30px] py-[18px]">
      <SheetClose asChild><Button type="button" variant="outline" disabled={pending}>取消</Button></SheetClose>
      <Button type="submit" disabled={pending || reading || (!publication && (!hasContent || !audienceReady))}>
        {pending ? "提交中…" : publication ? "确认更新并通知" : "保存草稿"}
      </Button>
    </SheetFooter>
  </form>
}

function AnnouncementDetails({ publication, status, timeZone, language, onLanguageChange, onUpdate, onWithdraw }: {
  publication: AnnouncedMessage
  status: "published" | "withdrawn"
  timeZone: string
  language: AnnouncementLocale
  onLanguageChange: (language: AnnouncementLocale) => void
  onUpdate: () => void
  onWithdraw: (trigger: HTMLButtonElement) => void
}) {
  const { subject, recipientCount, readCount } = publication
  const appCode = useApplicationCode()
  const { data: access } = useManagementAccess()
  const [exporting, setExporting] = useState(false)
  const readRate = recipientCount ? readCount / recipientCount : 0

  async function exportReceipts() {
    setExporting(true)
    try {
      const count = await downloadAnnouncementReceipts(appCode, publication.id, timeZone)
      toast.success(`已导出 ${count} 条收件明细`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "导出失败，请重试。")
    } finally {
      setExporting(false)
    }
  }

  const history = publication.history.toReversed().sort((a, b) => b.at.localeCompare(a.at))
  const versions = announcementVersions(publication)

  return <>
    <SheetHeader className={announcementSheetHeader}>
      <SheetTitle>人工消息详情</SheetTitle>
      <SheetDescription>查看消息内容和发布记录。</SheetDescription>
    </SheetHeader>
    <div className={announcementSheetBody}>
      <div className="flex min-w-0 flex-col gap-6 px-[30px] py-[30px] lg:overflow-y-auto">
        <section className="flex flex-col gap-3" aria-labelledby="announcement-audience-heading">
          <h3 id="announcement-audience-heading" className="text-base font-medium">消息配置</h3>
          <AnnouncementAudienceSummary publication={publication} showTargetTree>
            <div><dt className="text-muted-foreground">状态</dt><dd><Badge variant={status === "published" ? "success" : "secondary"}>{statuses[status]}</Badge></dd></div>
          </AnnouncementAudienceSummary>
        </section>
        <section className="flex flex-col gap-3 border-t pt-5" aria-labelledby="announcement-publication-heading">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 id="announcement-publication-heading" className="text-base font-medium">发布记录</h3>
            {access?.exportRecipients && <Button type="button" variant="outline" size="sm"
              disabled={exporting || !recipientCount} onClick={exportReceipts}>
              {exporting ? <Spinner data-icon="inline-start" /> : <DownloadIcon data-icon="inline-start" />}
              {exporting ? "导出中…" : "导出明细"}
            </Button>}
          </div>
          <dl className={announcementDetailFields + " sm:grid-cols-4"}>
            <div><dt className="text-muted-foreground">推送人数</dt><dd className="tabular-nums">{recipientCount}</dd></div>
            <div><dt className="text-muted-foreground">已读人数</dt><dd className="tabular-nums">{readCount}</dd></div>
            <div><dt className="text-muted-foreground">未读人数</dt><dd className="tabular-nums">{recipientCount - readCount}</dd></div>
            <div><dt className="text-muted-foreground">已读率</dt><dd className="tabular-nums">{(readRate * 100).toFixed(2)}%</dd></div>
          </dl>
          {history.length > 0 ? <ol className="audit-timeline" aria-label="人工消息操作记录">
            {history.map((entry, index) => <li key={`${entry.action}-${entry.revision}`} className="audit-timeline__item" data-latest={index === 0}>
              <div className="audit-timeline__track" aria-hidden="true">
                <span className="audit-timeline__node" data-tone={entry.action === "withdrawn" ? "destructive" : "success"} />
              </div>
              <div className="audit-timeline__content">
                <div className="audit-timeline__heading">
                  <h4>{historyActions[entry.action]}</h4>
                </div>
                <div className="audit-timeline__meta">
                  <time dateTime={entry.at}>{formatDateTime(entry.at, { timeZone, includeSeconds: true })}</time>
                  <span className="audit-timeline__operator"><span aria-hidden="true">·</span><span>操作人：{entry.actor?.trim() || "—"}</span></span>
                </div>
              </div>
            </li>)}
          </ol> : <Empty className="min-h-28"><EmptyHeader><EmptyTitle>暂无发布记录</EmptyTitle></EmptyHeader></Empty>}
        </section>
      </div>
      <div className={announcementPreviewPane}>
        <AppPreview>
          <Tabs value={language} onValueChange={(locale) => onLanguageChange(locale as AnnouncementLocale)}>
            <MessageLanguageTabs />
            <TabsContent value={language} className="flex flex-col gap-3 pt-2">
              {!versions[language] && <p className="text-xs text-muted-foreground">此语言暂无版本，以下为原文。</p>}
              <MessageAppPreview content={localizedAnnouncement(publication, language)} subject={subject} language={language} publishedAt={publication.createdAt} />
            </TabsContent>
          </Tabs>
        </AppPreview>
      </div>
    </div>
    {status !== "withdrawn" && <SheetFooter className="shrink-0 flex-row flex-wrap justify-end border-t px-[30px] py-[18px]">
      <Button type="button" variant="outline" onClick={(event) => onWithdraw(event.currentTarget)}>撤回</Button>
      <Button type="button" onClick={onUpdate}>更新通知</Button>
    </SheetFooter>}
  </>
}

export function ManualMessageManagement({ catalog }: { catalog: DemoCatalog }) {
  const runDemoAction = useApplicationAction()
  const messages = useApplicationView<ManualMessageRow[]>("view=manual-messages", true)
  const subjects = useApplicationView<ManagedMessageSubject[]>("view=subjects", true)
  const [editing, setEditing] = useState<AnnouncementDraft>()
  const [validateForPublish, setValidateForPublish] = useState(false)
  const [open, setOpen] = useState(false)
  const [selection, setSelection] = useState<Exclude<ManualMessageRow, { status: "draft" }>>()
  const [detailsLanguage, setDetailsLanguage] = useState<AnnouncementLocale>("zh")
  const [roles, setRoles] = useState<Role[]>([])
  const [updating, setUpdating] = useState<AnnouncedMessage>()
  const [publishing, setPublishing] = useState<AnnouncementDraft>()
  const [deletingDraft, setDeletingDraft] = useState<AnnouncementDraft>()
  const [withdrawal, setWithdrawal] = useState<AnnouncedMessage>()
  const [withdrawing, setWithdrawing] = useState(false)
  const [busy, setBusy] = useState("")
  const rowSheetTrigger = useRef<HTMLButtonElement>(null)
  const newDraftTrigger = useRef<HTMLButtonElement>(null)
  const deleteDraftTrigger = useRef<HTMLButtonElement>(null)
  const withdrawalTrigger = useRef<HTMLButtonElement>(null)
  const timeZone = useTimezone()
  const latest = messages.data?.find((row) => row.status !== "draft" && row.id === selection?.id)
  const selected = latest && latest.status !== "draft" ? latest : selection
  const publishingSender = publishing && subjects.data?.find(({ id }) => id === (publishing.subjectId ?? DEFAULT_MANUAL_SUBJECT_ID))
  function openEditor(draft?: AnnouncementDraft, forPublish = false) {
    setRoles(availableMessageRoles(catalog))
    setEditing(draft)
    setValidateForPublish(forPublish)
    setOpen(true)
  }
  const createButton = <Button ref={newDraftTrigger} type="button" onClick={() => openEditor()}><PlusIcon data-icon="inline-start" />新增人工消息</Button>

  function reviewPublication(draft: AnnouncementDraft) {
    if (firstIncompleteAnnouncementLanguage(draft)) openEditor(draft, true)
    else setPublishing(draft)
  }

  async function publish(draft: AnnouncementDraft) {
    const authorizedRoles = new Set(availableMessageRoles(catalog).map(({ id }) => id))
    if ((draft.roleIds ?? ["role-manager"]).some((id) => !authorizedRoles.has(id))) {
      toast.error("目标角色已变化，请编辑消息后重新选择。")
      return
    }
    setBusy(draft.id)
    try {
      const response = await runDemoAction<{ duplicate: boolean; status: string }>({
        action: "publish-announcement-draft", id: draft.id, updatedAt: draft.updatedAt,
      })
      toast.success(response.duplicate ? "请在详情中查看发布记录" : "消息已发布")
      setPublishing(undefined)
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "暂时无法发布消息。")
    } finally {
      setBusy("")
    }
  }

  async function deleteDraft(draft: AnnouncementDraft) {
    setBusy(draft.id)
    try {
      await runDemoAction({ action: "delete-announcement-draft", id: draft.id, updatedAt: draft.updatedAt })
      deleteDraftTrigger.current = null
      toast.success("草稿已删除")
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "暂时无法删除草稿。")
      messages.reload()
    } finally {
      setDeletingDraft(undefined)
      setBusy("")
    }
  }

  async function withdraw(publication: AnnouncedMessage) {
    setWithdrawing(true)
    try {
      await runDemoAction({ action: "withdraw-announcement", id: publication.id })
      toast.success("消息已撤回")
      setWithdrawal(undefined)
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "暂时无法撤回消息。")
    } finally {
      setWithdrawing(false)
    }
  }

  function requestWithdrawal(publication: AnnouncedMessage, trigger: HTMLButtonElement) {
    withdrawalTrigger.current = trigger
    setWithdrawal(publication)
  }

  return (
    <>
      <MessageManagementTable
        label="人工消息列表"
        rows={messages.data}
        error={messages.error ?? subjects.error}
        reload={() => { messages.reload(); subjects.reload() }}
        columns={9}
        searchLabel="消息标题"
        searchText={(row) => {
          const content = row.status === "draft" ? row.draft : row.publication
          return Object.values(announcementVersions(content)).map(({ title }) => title).join(" ")
        }}
        filter={{
          label: "目标 DSP", allLabel: "全部范围",
          options: [{ value: "broadcast", label: "全网" }, ...catalog.fleets.map(({ id, name }) => ({ value: id, label: name }))],
          valueOf: (row) => {
            const audience = row.status === "draft" ? row.draft : row.publication
            return audience.targetScope === "all" ? "broadcast" : fixedAnnouncementTargets(audience)[0] ?? ""
          },
          matches: (row, id) => {
            const audience = row.status === "draft" ? row.draft : row.publication
            return audience.targetScope === "all" ? id === "broadcast" : fixedAnnouncementTargets(audience).includes(id)
          },
        }}
        secondaryFilter={{
          label: "状态", allLabel: "全部",
          options: Object.entries(statuses).map(([value, label]) => ({ value, label })),
          valueOf: (row) => row.status,
        }}
        empty="暂无人工消息"
        action={createButton}
        className="min-w-[54rem]"
        header={<>
          <TableHead className="w-16 text-center">头像</TableHead>
          <TableHead className="w-32">消息主体</TableHead>
          <TableHead className="w-52">消息标题</TableHead>
          <TableHead className="w-24">目标 DSP</TableHead>
          <TableHead>目标角色</TableHead>
          <TableHead>状态</TableHead>
          <TableHead className="text-center">休息免打扰</TableHead>
          <TableHead title={timeZone}>发布时间</TableHead>
          <TableHead sticky="right" className="w-48 min-w-48 text-center">操作</TableHead>
        </>}
        renderRow={(row) => {
          const item = row.status === "draft" ? row.draft : row.publication
          const draftSubject = row.status === "draft"
            ? subjects.data?.find(({ id }) => id === (row.draft.subjectId ?? DEFAULT_MANUAL_SUBJECT_ID))
            : undefined
          const subject = row.status === "draft" ? draftSubject : row.publication.subject
          const fixedTargets = fixedAnnouncementTargets(item)
          const targetLabel = announcementTargetLabel(item, catalog)
          const roleNames = row.status === "draft"
            ? roleCatalog.filter(({ id }) => (row.draft.roleIds ?? ["role-manager"]).includes(id)).map(({ name }) => name)
            : row.publication.roles.map(({ name }) => name)
          const publishedAt = row.status === "draft" ? undefined : row.publication.createdAt
          return <TableRow key={row.id}>
            <TableCell className="text-center">
              <div className="flex justify-center">
                {subject ? <MessageSubjectAvatar name={subject.names.zh} src={subject.avatar ?? draftSubject?.defaultAvatar} size="default" className="after:hidden" /> : "—"}
              </div>
            </TableCell>
            <TableCell className="py-2 whitespace-normal wrap-anywhere">{subject?.names.zh ?? "—"}</TableCell>
            <TableCell className="whitespace-normal wrap-anywhere">{item.title || "未命名消息"}</TableCell>
            <TableCell className="whitespace-nowrap">
              {item.targetScope !== "all" && fixedTargets.length > 1 ? <Tooltip>
                <TooltipTrigger asChild>
                  <span tabIndex={0} className="inline-flex items-baseline gap-1 rounded-sm outline-none focus-visible:ring-1 focus-visible:ring-ring">
                    <span className="max-w-20 truncate">{fleetName(catalog, fixedTargets[0])}</span><span>等 {fixedTargets.length} 个</span>
                  </span>
                </TooltipTrigger>
                <TooltipContent><span className="wrap-anywhere">{targetLabel}</span></TooltipContent>
              </Tooltip> : targetLabel}
            </TableCell>
            <TableCell className="whitespace-normal">{roleNames.join("、")}</TableCell>
            <TableCell><Badge variant={row.status === "published" ? "success" : "secondary"} size="sm">{statuses[row.status]}</Badge></TableCell>
            <TableCell className="text-center">{item.delayDuringRest ? "开启" : "关闭"}</TableCell>
            <TableCell className="tabular-nums">
              {publishedAt && <time className="whitespace-nowrap tabular-nums" dateTime={publishedAt}>{formatDateTime(publishedAt, { timeZone, includeSeconds: true })}</time>}
            </TableCell>
            <TableCell sticky="right" className="text-center">
              <div className="grid grid-cols-[minmax(0,1fr)_4.5rem_minmax(0,1fr)] items-center justify-items-center gap-1">
                {row.status !== "draft" ? <>
                  <Button type="button" size="xs" variant="link" className="col-start-1" aria-label={`详情 ${item.title}`} onClick={(event) => {
                    rowSheetTrigger.current = event.currentTarget
                    setDetailsLanguage("zh")
                    setSelection(row)
                  }}>详情</Button>
                  {row.status !== "withdrawn" && <>
                    <Button type="button" size="xs" variant="link" className="col-start-2" aria-label={`更新通知 ${item.title}`} onClick={(event) => {
                      rowSheetTrigger.current = event.currentTarget
                      setDetailsLanguage("zh")
                      setUpdating(row.publication)
                    }}>更新通知</Button>
                    <Button type="button" size="xs" variant="link" className="col-start-3" aria-label={`撤回 ${item.title}`}
                      onClick={(event) => requestWithdrawal(row.publication, event.currentTarget)}>撤回</Button>
                  </>}
                </> : <>
                  <Button type="button" size="xs" variant="link" className="col-start-1" disabled={busy === row.id} onClick={() => openEditor(row.draft)}>编辑</Button>
                  <Button type="button" size="xs" variant="link" className="col-start-2" disabled={Boolean(busy) || !draftSubject?.enabled} onClick={() => reviewPublication(row.draft)}>发布</Button>
                  <Button type="button" size="xs" variant="link" className="col-start-3" disabled={Boolean(busy)}
                    aria-label={`删除草稿 ${item.title || "未命名消息"}`} onClick={(event) => {
                      deleteDraftTrigger.current = event.currentTarget
                      setDeletingDraft(row.draft)
                    }}>删除</Button>
                </>}
              </div>
            </TableCell>
          </TableRow>
        }}
      />
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className={announcementSheet}>
          <SheetHeader className={announcementSheetHeader}>
            <SheetTitle>{editing ? "编辑人工消息" : "新增人工消息"}</SheetTitle>
            <SheetDescription>填写消息并保存草稿。</SheetDescription>
          </SheetHeader>
          {open && <AnnouncementEditor key={editing?.id ?? "new"} catalog={catalog} subjects={subjects.data ?? []} roles={roles} draft={editing}
            validateForPublish={validateForPublish} onSaved={() => setOpen(false)} />}
        </SheetContent>
      </Sheet>
      <Sheet open={Boolean(selection || updating)} onOpenChange={(detailOpen) => {
        if (!detailOpen) {
          if (updating) setUpdating(undefined)
          else setSelection(undefined)
        }
      }}>
        <SheetContent className={announcementSheet} onCloseAutoFocus={(event) => {
          if (rowSheetTrigger.current?.isConnected) {
            event.preventDefault()
            rowSheetTrigger.current.focus()
          }
        }}>
          {updating ? <>
            <SheetHeader className={announcementSheetHeader}>
              <SheetTitle>更新通知</SheetTitle>
              <SheetDescription>新版立即进入原收件人的收件箱，手机提醒沿用休息免打扰设置。</SheetDescription>
            </SheetHeader>
            <AnnouncementEditor publication={updating} catalog={catalog} subjects={[]} roles={[]} preferredLanguage={detailsLanguage}
              onSaved={() => setUpdating(undefined)} />
          </> : selected && <AnnouncementDetails publication={selected.publication} status={selected.status} timeZone={timeZone}
            language={detailsLanguage} onLanguageChange={setDetailsLanguage} onUpdate={() => setUpdating(selected.publication)}
            onWithdraw={(trigger) => requestWithdrawal(selected.publication, trigger)} />}
        </SheetContent>
      </Sheet>
      <AlertDialog open={Boolean(publishing)} onOpenChange={(next) => { if (!next && !busy) setPublishing(undefined) }}>
        <AlertDialogContent className="sm:max-w-3xl">
          <AlertDialogHeader>
            <AlertDialogTitle>发布人工消息</AlertDialogTitle>
            <AlertDialogDescription>确认发送「{publishing?.title}」给下列 DSP 和角色的在职成员。</AlertDialogDescription>
          </AlertDialogHeader>
          {publishing && <div className="grid min-h-0 gap-4 overflow-y-auto pr-1 sm:grid-cols-2">
          <dl className="flex flex-col gap-2">
            <div><dt className="text-muted-foreground">目标 DSP</dt><dd>{announcementTargetLabel(publishing, catalog)}</dd></div>
            <div><dt className="text-muted-foreground">目标角色</dt><dd>{roleCatalog.filter(({ id }) => (publishing.roleIds ?? ["role-manager"]).includes(id)).map(({ name }) => name).join("、")}</dd></div>
            <div><dt className="text-muted-foreground">休息免打扰</dt><dd>{publishing.delayDuringRest ? "开启" : "关闭"}</dd></div>
          </dl>
          <Tabs defaultValue="zh" className="min-w-0">
            <MessageLanguageTabs />
            {announcementLocales.map((language) => <TabsContent key={language} value={language} className="pt-2">
              <AppPreview>
                <MessageAppPreview content={localizedAnnouncement(publishing, language)} language={language}
                  subject={publishingSender && { ...publishingSender, avatar: publishingSender.avatar ?? publishingSender.defaultAvatar }} />
              </AppPreview>
            </TabsContent>)}
          </Tabs>
          </div>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={Boolean(busy)}>取消</AlertDialogCancel>
            <Button type="button" disabled={Boolean(busy) || !publishing} onClick={() => { if (publishing) void publish(publishing) }}>{busy ? "发布中…" : "确认发布"}</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={Boolean(deletingDraft)} onOpenChange={(next) => { if (!next && !busy) setDeletingDraft(undefined) }}>
        <AlertDialogContent onCloseAutoFocus={(event) => {
          const trigger = deleteDraftTrigger.current?.isConnected ? deleteDraftTrigger.current : newDraftTrigger.current
          if (trigger) {
            event.preventDefault()
            trigger.focus()
          }
        }}>
          <AlertDialogHeader>
            <AlertDialogTitle>删除人工消息草稿</AlertDialogTitle>
            <AlertDialogDescription>将删除「{deletingDraft?.title || "未命名消息"}」草稿，删除后无法恢复。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={Boolean(busy)}>取消</AlertDialogCancel>
            <Button type="button" variant="destructive" disabled={Boolean(busy) || !deletingDraft}
              onClick={() => { if (deletingDraft) void deleteDraft(deletingDraft) }}>{busy ? "删除中…" : "确认删除"}</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={Boolean(withdrawal)} onOpenChange={(next) => { if (!next && !withdrawing) setWithdrawal(undefined) }}>
        <AlertDialogContent onCloseAutoFocus={(event) => {
          if (withdrawalTrigger.current?.isConnected) {
            event.preventDefault()
            withdrawalTrigger.current.focus()
          }
        }}>
          <AlertDialogHeader>
            <AlertDialogTitle>撤回人工消息</AlertDialogTitle>
            <AlertDialogDescription>撤回「{withdrawal?.title}」后，将从 Web 和 App 收件箱移除这条消息，并取消尚未发送的手机提醒。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={withdrawing}>取消</AlertDialogCancel>
            <Button type="button" variant="destructive" disabled={withdrawing || !withdrawal}
              onClick={() => { if (withdrawal) void withdraw(withdrawal) }}>{withdrawing ? "撤回中…" : "确认撤回"}</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
