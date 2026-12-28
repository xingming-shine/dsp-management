"use client"

import Link from "next/link"
import { useEffect, useRef, useState, type FormEvent } from "react"
import { ChevronDownIcon } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { TableCell, TableHead, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { invalidDspIds, loadDemoDmsOrgTree, scopeDmsOrgTree, type DmsOrgSnapshot } from "@/features/system-management/dms-org-tree-demo"
import { DmsOrgTreePicker } from "@/features/system-management/dms-org-tree-picker"
import { formatDateTime } from "@/lib/date-time"
import { fleetName, inboxLink } from "./demo-client"
import { announcementLanguageLabels } from "./announcement-content"
import { METRIC_NAME_MAX_LENGTH, announcementLocales, REST_DO_NOT_DISTURB_DESCRIPTION, MESSAGE_BODY_MAX_LENGTH, MESSAGE_TITLE_MAX_LENGTH, systemDemoKinds, type AnnouncementLocale, type DemoCatalog, type DemoPublication, type ManagedMessageSubject, type MessagePublishResult, type SystemMessageRule, type SystemMessageTemplate } from "./demo-types"
import { availableMessageRoles, MessageLanguageTabs, MessageRoleFields } from "./message-configuration-fields"
import { MessageManagementTable } from "./management-table"
import { DemoViewError } from "./message-inbox"
import { MessageSubjectAvatar } from "./message-subject-avatar"
import { MessageSubjectSelect } from "./message-subject-select"
import { AppPreview, MessageAppPreview } from "./message-app-preview"
import { SceneGuide } from "./scene-editor"
import { terminalAction, sceneVersions, sceneOf, sceneStatus, sceneExample, preset } from "./message-scene"

import { Spinner } from "@/components/ui/spinner"
import { useApplicationAction, useApplicationView, useApplicationCode } from "./application-context"

function ruleTargetDsps(catalog: DemoCatalog, rule: SystemMessageRule) {
  if (rule.targetScope === "all") return "全网"
  return rule.organizationIds.map((id) => fleetName(catalog, id)).join("、") || "—"
}

const rulePaneLayout = "grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-[minmax(0,1fr)_452px] lg:overflow-hidden"

type PreviewNavigation = { driversOpen: boolean; onDriversOpen: (open: boolean) => void }

function RulePreview({ rule, subject, language, ...navigation }: PreviewNavigation & {
  rule: SystemMessageRule; subject?: ManagedMessageSubject; language: AnnouncementLocale
}) {
  const scene = sceneOf(rule)
  return <div className="min-w-0 border-t px-[30px] py-[30px] lg:overflow-y-auto lg:border-t-0 lg:border-l">
    <AppPreview>
      <MessageAppPreview language={language} rule={rule} {...navigation}
        subject={subject && { ...subject, avatar: subject.avatar ?? subject.defaultAvatar }} />
    </AppPreview>
    <section aria-label="跳转说明" className="mx-auto mt-5 flex w-full max-w-[390px] flex-col gap-4">
      <Separator />
      <h3 className="text-sm font-medium">跳转说明</h3>
      <div className="grid grid-cols-[max-content_max-content_minmax(0,1fr)] items-start gap-x-4 gap-y-3 text-sm" role="table" aria-label="各端处理方式">
        <div className="contents text-muted-foreground" role="row">
          <span role="columnheader">终端</span>
          <span role="columnheader">处理方式</span>
          <span role="columnheader">跳转目标或提示内容</span>
        </div>
        {(["app", "web"] as const).map(platform => {
          const action = terminalAction(scene, platform)
          return <div role="row" key={platform} className="contents">
            <span role="cell">{platform === "web" ? "Web 端" : "App 端"}</span>
            <span role="cell">{action.mode}</span>
            <span role="cell" className="min-w-0 wrap-anywhere">{action.description}</span>
          </div>
        })}
      </div>
    </section>
  </div>
}

function RuleDetails({ rule, catalog, subject }: { rule: SystemMessageRule; catalog: DemoCatalog; subject?: ManagedMessageSubject }) {
  const [language, setLanguage] = useState<AnnouncementLocale>("zh")
  const [driversOpen, setDriversOpen] = useState(false)
  const template = rule.translations[language]
  const fields = [
    ["场景名称",rule.name],
    ["场景编码",sceneOf(rule).sceneCode],
    ["来源系统",sceneOf(rule).sourceSystem],
    ["目标 DSP", ruleTargetDsps(catalog, rule)],
    ["目标角色", rule.recipients],
    ["规则状态", sceneStatus(rule)],
    ["休息免打扰", rule.delayDuringRest ? "开启" : "关闭"],
    ["是否展开到司机", rule.allowDriverDrill ? "是" : "否"],
  ]

  return (
    <div className={rulePaneLayout}>
      <div className="flex min-w-0 flex-col gap-5 px-[30px] py-[30px] lg:overflow-y-auto">
        <section className="flex flex-col gap-2" aria-label="推送场景描述">
          <h3 className="font-medium">推送场景描述</h3>
          <p className="whitespace-pre-wrap wrap-anywhere">{rule.description || "—"}</p>
        </section>
        <section className="flex flex-col gap-3 border-t pt-4" aria-label="消息配置">
          <h3 className="font-medium">消息配置</h3>
          <dl className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1">
              <dt className="text-muted-foreground">消息主体</dt>
              <dd className="flex items-center gap-2">
                {subject && <MessageSubjectAvatar name={subject.names.zh} src={subject.avatar ?? subject.defaultAvatar} />}
                <span className="wrap-anywhere">{subject?.names.zh ?? "—"}</span>
              </dd>
            </div>
            {fields.map(([label, value]) => <div key={label} className="flex flex-col gap-1">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="wrap-anywhere">{value}</dd>
            </div>)}
          </dl>
        </section>
        <Tabs value={language} onValueChange={(value) => setLanguage(value as AnnouncementLocale)} className="border-t pt-4">
          <MessageLanguageTabs />
          <TabsContent value={language} className="pt-2">
            <dl className="flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <dt className="text-muted-foreground">消息标题</dt>
                <dd className="wrap-anywhere">{template.title}</dd>
              </div>
              <div className="flex flex-col gap-1">
                <dt className="text-muted-foreground">消息内容</dt>
                <dd className="whitespace-pre-wrap wrap-anywhere">{template.body}</dd>
              </div>
              {rule.variables.length > 0 && <div className="flex flex-col gap-1">
                <dt className="text-muted-foreground">可用变量</dt>
                <dd className="wrap-anywhere">{rule.variables.map((variable) => `{${variable}}`).join("、")}</dd>
              </div>}
            </dl>
          </TabsContent>
        </Tabs>
        <MetricConfiguration names={rule.metricNames} language={language} />
      </div>
      <RulePreview rule={rule} subject={subject} language={language} driversOpen={driversOpen} onDriversOpen={setDriversOpen} />
    </div>
  )
}

const metricGroups = { summary: "指标卡片配置", drivers: "司机明细指标" } as const
type MetricGroup = keyof typeof metricGroups

function MetricCode({ code }: { code: string }) {
  return <span className="flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
    <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-brand" />
    <span className="wrap-anywhere"><span className="sr-only">指标编码 </span>{code}</span>
  </span>
}

function MetricConfiguration({ names, language, onChange, onFocus, disabled }: {
  names: SystemMessageRule["metricNames"]
  language: AnnouncementLocale
  onChange?: (names: SystemMessageRule["metricNames"]) => void
  onFocus?: (group: MetricGroup, locale: AnnouncementLocale) => void
  disabled?: boolean
}) {
  return (Object.keys(metricGroups) as MetricGroup[]).map(group => {
    const metrics = Object.entries(names[group])
    if (!metrics.length) return null
    return <section key={group} aria-label={metricGroups[group]} className="@container flex min-w-0 flex-col gap-3 border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium">{metricGroups[group]}</h3>
        <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">共 {metrics.length} 个指标</span>
      </div>
      {onChange ? metrics.map(([code, labels]) =>
        <FieldSet key={code} disabled={disabled} className="ms-3 min-w-0 gap-2 @md:ms-4">
          <FieldLegend variant="label" className="mb-1">
            <MetricCode code={code} />
          </FieldLegend>
          <div className="grid gap-3 @md:grid-cols-3">
            {announcementLocales.map(locale => {
              const id = `metric-${group}-${code}-${locale}`
              const invalid = !labels[locale].trim()
              return <Field key={locale} data-invalid={invalid} className="min-w-0 gap-1">
                <FieldLabel htmlFor={id}>
                  <span className="sr-only">{metricGroups[group]} {code} </span>{announcementLanguageLabels[locale]}
                </FieldLabel>
                <Input id={id} lang={locale} maxLength={METRIC_NAME_MAX_LENGTH} value={labels[locale]}
                  className="not-focus:truncate" title={labels[locale]} aria-invalid={invalid}
                  aria-describedby={invalid ? id + "-error" : undefined} required pattern=".*\S.*"
                  onFocus={() => onFocus?.(group, locale)}
                  onChange={event => onChange({
                    ...names, [group]: { ...names[group], [code]: { ...labels, [locale]: event.target.value } },
                  })} />
                {invalid && <FieldError id={id + "-error"}>请填写指标名称</FieldError>}
              </Field>
            })}
          </div>
        </FieldSet>
      ) : <dl className="ms-3 grid grid-cols-2 gap-3 @md:ms-4">
        {metrics.map(([code, labels]) => <div key={code} className="flex flex-col gap-1 wrap-anywhere">
          <dt><MetricCode code={code} /></dt>
          <dd lang={language}>{labels[language]}</dd>
        </div>)}
      </dl>}
    </section>
  })
}

function RuleEditor({ rule, catalog, subjects, onSaved, onBusy }: { onBusy:(value:boolean)=>void; rule: SystemMessageRule; catalog: DemoCatalog; subjects: ManagedMessageSubject[]; onSaved: () => void }) {
  const runDemoAction = useApplicationAction()
  const [draft, setDraft] = useState(rule)
  const tokens = rule.variables
  const roles = availableMessageRoles(catalog)
  const [language, setLanguage] = useState<AnnouncementLocale>("zh")
  const [driversOpen, setDriversOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")
  const [treeOpen, setTreeOpen] = useState(false)
  const [treeRequest, setTreeRequest] = useState(0)
  const [orgTree, setOrgTree] = useState<{ snapshot: DmsOrgSnapshot | null; syncing: boolean; error: boolean }>({
    snapshot: null, syncing: true, error: false,
  })
  const titleInput = useRef<HTMLInputElement>(null)
  const bodyInput = useRef<HTMLTextAreaElement>(null)
  const variableField = useRef<keyof SystemMessageTemplate>("body")
  const subject = subjects.find(({ id }) => id === draft.subjectId)
  const template = draft.translations[language]
  const incomplete = announcementLocales.filter((locale) => {
    const { title, body } = draft.translations[locale]
    return !title.trim() || !body.trim() || Object.values(draft.metricNames).some(group =>
      Object.values(group).some(labels => !labels[locale].trim()))
  })
  const selectedRoles = draft.roleIds.filter((id) => roles.some((role) => role.id === id))
  const invalidOrganizations = invalidDspIds(draft.organizationIds, orgTree.snapshot)
  const ready = draft.targetScope === "all" ||
    (!orgTree.syncing && !orgTree.error && draft.organizationIds.length > 0 && !invalidOrganizations.length)

  useEffect(() => {
    if (draft.targetScope === "all") return
    let current = true
    void loadDemoDmsOrgTree().then((snapshot) => {
      if (current) setOrgTree({ snapshot: scopeDmsOrgTree(snapshot, catalog.fleets.map(({ id }) => id)), syncing: false, error: false })
    }).catch(() => {
      if (current) setOrgTree((state) => ({ ...state, syncing: false, error: true }))
    })
    return () => { current = false }
  }, [catalog.fleets, draft.targetScope, treeRequest])

  const change = (update: Partial<SystemMessageRule>) => setDraft((previous) => ({ ...previous, ...update }))

  function changeTemplate(field: keyof SystemMessageTemplate, value: string) {
    setDraft((previous) => ({
      ...previous,
      translations: {
        ...previous.translations,
        [language]: { ...previous.translations[language], [field]: value },
      },
    }))
  }

  function insertVariable(variable: string) {
    const field = variableField.current
    const input = field === "title" ? titleInput.current : bodyInput.current
    if (!input) return
    const token = `{${variable}}`
    const start = input.selectionStart ?? input.value.length
    const end = input.selectionEnd ?? start
    const value = input.value.slice(0, start) + token + input.value.slice(end)
    if (value.length > input.maxLength) {
      setError(`当前字段最多允许 ${input.maxLength} 个字符。`)
      return
    }
    setError("")
    changeTemplate(field, value)
    input.focus()
    requestAnimationFrame(() => {
      if (document.activeElement !== input) return
      input.setSelectionRange(start + token.length, start + token.length)
    })
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    if (!subject || !ready || !selectedRoles.length) {
      setError("请选择消息主体、有效发送范围和至少一个目标角色。")
      return
    }
    if (incomplete.length) {
      setLanguage(incomplete[0])
      setError("请补齐中文、英文和西班牙文的标题、正文及指标名称。")
      return
    }
    setSaving(true)
    onBusy(true)
    setError("")
    try {
      await runDemoAction({
        action:"save-system-rule", kind:rule.kind, scene:sceneVersions(sceneOf(rule),rule.definitionVersion), subjectId: draft.subjectId,
        description: draft.description, targetScope: draft.targetScope,
        organizationIds: draft.targetScope === "all" ? [] : draft.organizationIds,
        roleIds: selectedRoles, enabled: draft.enabled, delayDuringRest: draft.delayDuringRest,
        allowDriverDrill: draft.allowDriverDrill, translations: draft.translations, metricNames: draft.metricNames,
      })
      toast.success("系统消息配置已保存")
      onSaved()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "暂时无法保存配置。")
    } finally {
      setSaving(false)
      onBusy(false)
    }
  }

  return (
    <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
      <div className={rulePaneLayout}>
        <div className="min-w-0 px-[30px] py-[30px] lg:overflow-y-auto">
          <FieldGroup className="min-w-0">
          <Field className="sm:max-w-72">
            <FieldLabel htmlFor="rule-subject">消息主体</FieldLabel>
            <MessageSubjectSelect id="rule-subject" subjects={subjects} value={draft.subjectId} disableInactive onValueChange={(subjectId) => change({ subjectId })} />
          </Field>
          <div className="flex flex-col items-start gap-2">
            <Field orientation="horizontal" className="w-auto">
              <FieldLabel htmlFor="rule-enabled">启用消息</FieldLabel>
              <Switch id="rule-enabled" checked={draft.enabled && Boolean(subject?.enabled)} disabled={!subject?.enabled}
                onCheckedChange={(enabled) => change({ enabled })} />
            </Field>
            {!subject?.enabled && <FieldDescription>请先选择已启用的消息主体。</FieldDescription>}
          </div>
          <div className="flex flex-col items-start gap-2">
            <Field orientation="horizontal" className="w-auto">
              <FieldLabel htmlFor="rule-delay">休息免打扰</FieldLabel>
              <Switch id="rule-delay" aria-describedby="rule-delay-hint" checked={draft.delayDuringRest}
                onCheckedChange={(delayDuringRest) => change({ delayDuringRest })} />
            </Field>
            <FieldDescription id="rule-delay-hint">{REST_DO_NOT_DISTURB_DESCRIPTION}</FieldDescription>
          </div>
          <FieldSet>
            <FieldLegend variant="label">发送范围</FieldLegend>
            <RadioGroup aria-label="发送范围" value={draft.targetScope} disabled={saving} className="flex flex-wrap gap-x-6 gap-y-2"
              onValueChange={(value) => {
                const targetScope = value === "all" ? "all" : "selected"
                change({ targetScope })
                if (targetScope === "selected") setTreeOpen(true)
              }}>
              <Field orientation="horizontal" className="w-auto">
                <RadioGroupItem value="all" id="rule-scope-all" />
                <FieldLabel htmlFor="rule-scope-all">全网</FieldLabel>
              </Field>
              <Field orientation="horizontal" className="w-auto">
                <RadioGroupItem value="selected" id="rule-scope-selected" />
                <FieldLabel htmlFor="rule-scope-selected">指定 DSP</FieldLabel>
              </Field>
            </RadioGroup>
          </FieldSet>
          {draft.targetScope === "selected" && <Field>
            <FieldLabel htmlFor="rule-dsp-tree">目标 DSP</FieldLabel>
            <Collapsible open={treeOpen} onOpenChange={setTreeOpen} className="flex flex-col gap-3">
              <CollapsibleTrigger asChild>
                <Button id="rule-dsp-tree" type="button" variant="outline" className="w-full justify-between">
                  {draft.organizationIds.length ? `已选 ${draft.organizationIds.length - invalidOrganizations.length} 个有效 DSP` : "选择 DSP 车队"}
                  <ChevronDownIcon data-icon="inline-end" />
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <DmsOrgTreePicker snapshot={orgTree.snapshot} syncing={orgTree.syncing} syncError={orgTree.error}
                  purpose="发送范围" selected={draft.organizationIds} onChange={(organizationIds) => change({ organizationIds })} onSync={() => {
                    setOrgTree((state) => ({ ...state, syncing: true, error: false }))
                    setTreeRequest((request) => request + 1)
                  }} />
              </CollapsibleContent>
            </Collapsible>
            {orgTree.snapshot && invalidOrganizations.length > 0 && <FieldError>请展开组织树并移除无效的 DSP。</FieldError>}
          </Field>}
          <MessageRoleFields options={roles} values={draft.roleIds} onChange={(roleIds) => change({ roleIds })} />
          {draft.supportsDriverDrill && <Field orientation="horizontal" className="w-fit">
            <FieldLabel htmlFor="rule-drill">支持展开到司机维度</FieldLabel>
            <Switch id="rule-drill" checked={draft.allowDriverDrill}
              onCheckedChange={(allowDriverDrill) => { setDriversOpen(false); change({ allowDriverDrill }) }} />
          </Field>}
          <Field>
            <FieldLabel htmlFor="rule-description">推送场景描述</FieldLabel>
            <Textarea id="rule-description" rows={2} value={draft.description}
              onChange={(event) => change({ description: event.target.value })} />
          </Field>
          <Tabs value={language} onValueChange={(value) => setLanguage(value as AnnouncementLocale)}>
            <MessageLanguageTabs incomplete={incomplete} disabled={saving} />
            <TabsContent value={language} className="flex flex-col gap-4 pt-2">
              <Field>
                <FieldLabel htmlFor="rule-title">消息标题</FieldLabel>
                <Input id="rule-title" ref={titleInput} lang={language} value={template.title} maxLength={MESSAGE_TITLE_MAX_LENGTH}
                  onFocus={() => { setDriversOpen(false); variableField.current = "title" }} onChange={(event) => changeTemplate("title", event.target.value)} />
              </Field>
              <Field>
                <FieldLabel htmlFor="rule-body">消息内容</FieldLabel>
                <Textarea id="rule-body" ref={bodyInput} lang={language} rows={5} value={template.body} maxLength={MESSAGE_BODY_MAX_LENGTH}
                  onFocus={() => { setDriversOpen(false); variableField.current = "body" }} onChange={(event) => changeTemplate("body", event.target.value)} />
              </Field>
              {tokens.length > 0 && <FieldSet>
                <FieldLegend variant="label">插入变量</FieldLegend>
                <div className="flex flex-wrap gap-2">
                  {tokens.map((variable) => <Button key={variable} type="button" variant="outline" size="xs"
                    onClick={() => insertVariable(variable)}>{`{${variable}}`}</Button>)}
                </div>
              </FieldSet>}
            </TabsContent>
          </Tabs>
          <MetricConfiguration names={draft.metricNames} language={language} disabled={saving}
            onChange={metricNames => change({ metricNames })}
            onFocus={(group, locale) => {
              setLanguage(locale)
              setDriversOpen(group === "drivers" && draft.allowDriverDrill)
            }} />
          </FieldGroup>
        </div>
        <RulePreview rule={draft} subject={subject} language={language} driversOpen={driversOpen} onDriversOpen={setDriversOpen} />
      </div>
      <SheetFooter className="shrink-0 flex-row flex-wrap justify-end border-t px-[30px] py-[18px]">
        {error && <FieldError role="alert" className="me-auto max-w-full wrap-anywhere">{error}</FieldError>}
        <SheetClose asChild><Button type="button" variant="outline" disabled={saving}>取消</Button></SheetClose>
        <Button type="submit" disabled={saving}>{saving && <Spinner data-icon="inline-start"/>}保存配置</Button>
      </SheetFooter>
    </form>
  )
}

function simulationStatus(result: MessagePublishResult) {
  if (result.reason === "ZERO_RESULT") return "预警总量为 0，已跳过发布。"
  if (result.status === "skipped") return "消息规则、主体、车队范围或目标角色未满足发送条件。"
  if (result.duplicate) return "该事件已发布，收件箱保留原消息。"
  return result.phoneReminderAt
    ? "已进入 Web 和 App 收件箱，休息结束后将复查手机提醒条件。"
    : "已进入 Web 和 App 收件箱。"
}

function PendingPhoneReminders() {
  const runDemoAction = useApplicationAction()
  const history = useApplicationView<DemoPublication[]>("view=history", true)
  const [busy, setBusy] = useState("")
  const pendingReminders = history.data?.filter((item): item is DemoPublication & { phoneReminderAt: string } =>
    typeof item.phoneReminderAt === "string"
  )
  if (!pendingReminders?.length) return null

  async function remind(id: string) {
    setBusy(id)
    try {
      const { remindedCount } = await runDemoAction<{ remindedCount: number }>({ action: "simulate-phone-reminder", messageId: id })
      toast.success(remindedCount ? `已模拟提醒 ${remindedCount} 位未读用户` : "没有需要提醒的未读用户")
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "暂时无法模拟手机提醒。")
    } finally {
      setBusy("")
    }
  }

  return (
    <section aria-labelledby="simulation-queue-title" className="flex flex-col gap-3 border-t pt-4">
      <div>
        <h3 id="simulation-queue-title" className="font-medium">等待手机提醒</h3>
        <p className="text-xs text-muted-foreground">计划时间采用美东时间。</p>
      </div>
        {pendingReminders.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-2">
          <span>{item.title} · {formatDateTime(item.phoneReminderAt, { includeSeconds: true })}</span>
          <Button variant="outline" size="sm" disabled={Boolean(busy)} onClick={() => void remind(item.id)}>模拟休息结束</Button>
        </div>)}
    </section>
  )
}

export function SystemMessageSimulation({ catalog }: { catalog: DemoCatalog }) {
  const runDemoAction = useApplicationAction()
  const [open, setOpen] = useState(false)
  const appCode = useApplicationCode()
  const [kind, setKind] = useState<string>(systemDemoKinds[0])
  const [simulateRest, setSimulateRest] = useState(false)
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState<MessagePublishResult>()
  const [error, setError] = useState("")
  const settings = useApplicationView<SystemMessageRule[]>(open ? "view=settings" : "")
  const rules = settings.data
  const [fleetId,setFleetId]=useState("org-1")
  const fleet = catalog.fleets.find(({ id }) => id === fleetId)
  const [raw,setRaw]=useState<string>()
  const selected=rules?.find(r=>r.kind===kind)
  const example = selected && (!preset(selected.kind) || selected.supportsDriverDrill)
    ? sceneExample(sceneOf(selected), selected.kind) : undefined
  const fleetDrivers = catalog.drivers.filter(driver => driver.organizationId === fleetId)
  const sample = example && JSON.stringify({
    ...example, organizationId: fleetId,
    drivers: example.drivers?.slice(0, fleetDrivers.length).map((row, index) => ({
      ...row, driverId: fleetDrivers[index].id, driverName: fleetDrivers[index].name,
    })),
  }, null, 2)
  if (!fleet) return null
  const organizationId = fleet.id

  async function simulate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setResult(undefined)
    setError("")
    try {
      setResult(await runDemoAction<MessagePublishResult>({
        action: "simulate-system-message", kind, organizationId, simulateRest, occurrence: crypto.randomUUID(),
        ...(sample && {event:JSON.parse(raw??sample)}),
      }))
    } catch (reason) {
      setError(reason instanceof SyntaxError?"请检查请求 JSON 格式。":reason instanceof Error ? reason.message : "暂时无法模拟该业务事件。")
    } finally {
      setPending(false)
    }
  }

  function changeOpen(next: boolean) {
    if (pending) return
    setOpen(next)
    if (!next) {
      setRaw(undefined)
      setResult(undefined)
      setError("")
    }
  }

  return <Dialog open={open} onOpenChange={changeOpen}>
    <DialogTrigger asChild><Button variant="outline" size="sm">模拟消息</Button></DialogTrigger>
    <DialogContent
      className="flex max-h-[calc(100dvh-32px)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg"
      showCloseButton={!pending}
    >
      <DialogHeader className="shrink-0 px-[30px] pt-[30px] pb-4">
        <DialogTitle>模拟上游业务事件</DialogTitle>
        <DialogDescription>向 {fleet.name} 的 Web 和 App 发送同一条演示消息。</DialogDescription>
      </DialogHeader>
      <form onSubmit={simulate} className="flex min-h-0 flex-col">
        <div className="flex min-h-0 flex-col gap-4 overflow-y-auto px-[30px] pb-[30px]">
          {settings.error ? <DemoViewError error={settings.error} onRetry={settings.reload} /> : null}
          {!rules && !settings.error ? <Skeleton className="h-24 w-full" aria-label="正在加载演示场景" /> : null}
          {rules && <FieldGroup>
            <Field>
              <FieldLabel htmlFor="system-demo-scenario">业务场景</FieldLabel>
              <Select value={kind} onValueChange={(value) => { setKind(value); setRaw(undefined); setResult(undefined); setError("") }} disabled={pending}>
                <SelectTrigger id="system-demo-scenario"><SelectValue /></SelectTrigger>
                <SelectContent><SelectGroup>{rules.map(item => <SelectItem key={item.kind} value={item.kind}>{item.name}</SelectItem>)}</SelectGroup></SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="simulation-org">模拟车队</FieldLabel>
              <Select value={fleetId} onValueChange={v=>{setFleetId(v);setRaw(undefined);setResult(undefined);setError("")}}>
                <SelectTrigger id="simulation-org"><SelectValue/></SelectTrigger>
                <SelectContent><SelectGroup>{catalog.fleets.map(f=><SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}</SelectGroup></SelectContent>
              </Select>
            </Field>
            {sample && <Field>
              <FieldLabel htmlFor="simulation-event">请求 JSON</FieldLabel>
              <Textarea id="simulation-event" rows={9} className="max-h-56" value={raw??sample} onChange={e=>{setRaw(e.target.value);setResult(undefined)}}/>
              <FieldDescription>每次模拟创建一条独立演示事件。仅填写测试数据。</FieldDescription>
            </Field>}
            <Field orientation="horizontal">
              <Checkbox id="upstream-simulate-rest" checked={simulateRest} disabled={pending} onCheckedChange={(checked) => setSimulateRest(checked === true)} />
              <FieldLabel htmlFor="upstream-simulate-rest">模拟休息时段触发</FieldLabel>
            </Field>
            {error ? <FieldError role="alert">{error}</FieldError> : null}
            {result ? <p role="status">{simulationStatus(result)}</p> : null}
          </FieldGroup>}
          <PendingPhoneReminders />
        </div>
        <DialogFooter className="mx-0 mb-0 shrink-0 flex-row flex-wrap justify-end rounded-none bg-transparent px-[30px] py-[18px]">
          {appCode === "DSP" && <Button variant="outline" asChild><Link href={inboxLink(organizationId)}>打开车队收件箱</Link></Button>}
          <Button type="submit" disabled={pending || !rules}>{pending ? "触发中…" : "模拟触发"}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>
}

export function SystemMessageManagement({ catalog, subjects = [], subjectsError, reloadSubjects }: {
  catalog: DemoCatalog
  subjects?: ManagedMessageSubject[]
  subjectsError?: string
  reloadSubjects: () => void
}) {
  const settings = useApplicationView<SystemMessageRule[]>("view=settings", true)
  const [selection, setSelection] = useState<{ rule: SystemMessageRule; mode: "details" | "edit" | "guide"; open: boolean } | null>(null)
  const app=useApplicationCode()
  const [busy,setBusy]=useState(false)
  const actionTrigger = useRef<HTMLButtonElement>(null)
  const subjectsById = new Map(subjects.map((subject) => [subject.id, subject]))

  function openRule(rule: SystemMessageRule, mode: "details" | "edit" | "guide", trigger: HTMLButtonElement) {
    actionTrigger.current = trigger
    setSelection({ rule, mode, open: true })
  }

  function closeRule() {
    if(busy)return
    setSelection((current) => current && { ...current, open: false })
  }

  return (
    <>
      <MessageManagementTable
        label="已注册的系统消息" rows={settings.data} error={settings.error ?? subjectsError} reload={subjectsError ? reloadSubjects : settings.reload} columns={9}
        searchLabel="场景或消息标题" searchText={(rule) => [rule.name,sceneOf(rule).sceneCode,...Object.values(rule.translations).map(({ title }) => title)].join(" ")}
        filter={{ label: "消息主体", allLabel: "全部主体", options: subjects.filter(({ id }) => settings.data?.some((rule) => rule.subjectId === id)).map(({ id, names }) => ({ value: id, label: names.zh })), valueOf: (rule) => rule.subjectId }}
        empty="暂无系统消息"
        className="min-w-[56rem]"
        header={<>
          <TableHead className="w-16 text-center">头像</TableHead>
          <TableHead className="w-32">消息主体</TableHead>
          <TableHead className="w-52">场景名称</TableHead>
          <TableHead className="w-24">目标 DSP</TableHead>
          <TableHead>目标角色</TableHead>
          <TableHead>状态</TableHead>
          <TableHead className="text-center">休息免打扰</TableHead>
          <TableHead className="text-center">是否展开到司机</TableHead>
          <TableHead sticky="right" className="w-48 min-w-48 text-center">操作</TableHead>
        </>}
        renderRow={(rule) => {
          const subject = subjectsById.get(rule.subjectId)
          return (
            <TableRow key={rule.kind}>
              <TableCell className="text-center">
                <div className="flex justify-center">
                  {subject ? <MessageSubjectAvatar name={subject.names.zh} src={subject.avatar ?? subject.defaultAvatar} size="default" className="after:hidden" /> : "—"}
                </div>
              </TableCell>
              <TableCell className="py-2 whitespace-normal wrap-anywhere">{subject?.names.zh ?? "—"}</TableCell>
              <TableCell>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span tabIndex={0} className="block max-w-48 truncate rounded-sm outline-none focus-visible:ring-1 focus-visible:ring-ring">{rule.name}</span>
                  </TooltipTrigger>
                  <TooltipContent><span className="wrap-anywhere">{rule.name}{rule.title&&rule.name!==rule.title?" · "+rule.title:""}</span></TooltipContent>
                </Tooltip>
                <span className="block max-w-48 truncate text-muted-foreground" title={rule.name+" · "+sceneOf(rule).sceneCode}>{sceneOf(rule).sceneCode}</span>
              </TableCell>
              <TableCell className="py-2 whitespace-normal">{rule.subjectId?ruleTargetDsps(catalog, rule):"—"}</TableCell>
              <TableCell className="py-2 whitespace-normal">{rule.recipients||"—"}</TableCell>
              <TableCell><Badge variant={rule.enabled ? "success" : "secondary"} size="sm">{sceneStatus(rule)}</Badge></TableCell>
              <TableCell className="text-center">{rule.delayDuringRest ? "开启" : "关闭"}</TableCell>
              <TableCell className="text-center">{rule.allowDriverDrill ? "是" : "否"}</TableCell>
              <TableCell sticky="right" className="text-center">
                <div className="flex items-center justify-center gap-2">
                  <Button variant="link" size="xs" onClick={(event) => openRule(rule, "details", event.currentTarget)} aria-label={`查看${rule.name}详情`}>详情</Button>
                  <Button variant="link" size="xs" onClick={(event) => openRule(rule, "edit", event.currentTarget)} aria-label={`配置${rule.name}`}>配置</Button>
                  <Button variant="link" size="xs" onClick={e=>openRule(rule,"guide",e.currentTarget)} aria-label={rule.name+"接入说明"}>接入说明</Button>
                </div>
              </TableCell>
            </TableRow>
          )
        }}
      />
      <Sheet open={selection?.open ?? false} onOpenChange={(open) => { if (!open) closeRule() }}>
        <SheetContent
          className={selection?.mode === "guide"
            ? "data-[side=right]:w-full data-[side=right]:sm:max-w-2xl"
            : "data-[side=right]:w-full data-[side=right]:sm:w-[85vw] data-[side=right]:sm:max-w-none"}
          showCloseButton={!busy}
          onInteractOutside={e=>{if(selection?.mode==="edit")e.preventDefault()}}
          onCloseAutoFocus={(event) => {
            if (actionTrigger.current?.isConnected) {
              event.preventDefault()
              actionTrigger.current.focus()
            }
          }}
        >
          <SheetHeader className="shrink-0 border-b px-[30px] py-[30px]">
            <SheetTitle>{selection?.mode==="guide"?"接入说明":selection?.rule.name??"系统消息配置"}</SheetTitle>
            <SheetDescription>{selection?.mode==="guide"?"查看场景注册定义和消息事件示例":selection?.mode === "details" ? "系统消息详情" : "配置系统消息"}</SheetDescription>
          </SheetHeader>
          {selection?.mode === "details" && <RuleDetails key={selection.rule.kind} rule={selection.rule} catalog={catalog} subject={subjectsById.get(selection.rule.subjectId)} />}
          {selection?.mode==="guide"&&<SceneGuide rule={selection.rule} application={app}/>}
          {selection?.mode === "edit" && <RuleEditor onBusy={setBusy} key={selection.rule.kind} rule={selection.rule} catalog={catalog} subjects={subjects} onSaved={closeRule} />}
        </SheetContent>
      </Sheet>
    </>
  )
}
