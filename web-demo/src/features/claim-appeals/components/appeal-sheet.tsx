"use client"

import { useRef, useState, type FormEvent } from "react"
import { AlertCircleIcon, ArrowLeftIcon, EyeIcon, FileTextIcon, ImageIcon, PlusIcon, VideoIcon, XIcon } from "lucide-react"
import { toast } from "sonner"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"
import { BILL_LABELS, money } from "@/features/bills/model"
import { useBills } from "@/features/bills/store"
import { useOrganization } from "@/features/organizations/organization-context"
import { useTimezone } from "@/features/preferences/timezone-store"
import { formatDateTime } from "@/lib/date-time"
import { cn } from "@/lib/utils"
import { APPEAL_STATUS_LABELS, REVERSAL_STATUS_LABELS, canSupplementAppeal, createAppeal, formatRemainingDuration, formatSupplementRemaining, getMockEpssAppealDetail, getWaybillAppealAvailability, supplementAppeal, validateAppealMaterials, type Appeal, type AppealEligibility, type AppealStatus, type ReversalStatus } from "../model"
import { useClaimAppealAccess } from "../use-access"
import { queryMockEpssBillClaimDetails, queryMockEpssSingleClaim } from "../mock-epss-bill-claims"
import { updateClaimAppeals, useClaimAppeals } from "../store"
import { AppealMaterials } from "./appeal-materials"

export type AppealPanel = { mode: "create" | "detail"; billId: string; waybillNo: string; claimType?: string; appealId?: string }
type RelatedDetailKind = "waybill" | "issue"
const displayTime = (value: string | undefined, timezone: string) => value ? formatDateTime(value, { timeZone: timezone }) : "—"
function relatedDetailCopy(kind: RelatedDetailKind, claimType: string) {
  return kind === "issue"
    ? { title: "问题件详情", description: `财务理赔类型：${claimType}`, placeholder: "此处展示问题件系统（EPSS）的该运单问题件详情，原型暂不绘制实际内容。" }
    : { title: "派件运单详情", description: "运单详情展示区", placeholder: "此处展示“派件运单管理”的运单详情，原型暂不绘制实际内容。" }
}

export function AppealEligibilityBadge({ eligibility }: { eligibility: AppealEligibility }) {
  const availability = getWaybillAppealAvailability(eligibility)
  if (availability === "unavailable") return "/"
  if (availability === "eligible") return <Badge size="sm" variant="outline">可申诉</Badge>
  return <Badge size="sm" variant="secondary">{availability === "appealed" ? "已申诉" : "不可申诉"}</Badge>
}

export function AppealStatusBadge({ status }: { status: AppealStatus }) {
  return <Badge size="sm" variant={status === "approved" ? "success" : status === "rejected" ? "destructive" : status === "supplement_required" ? "warning" : "secondary"}>{APPEAL_STATUS_LABELS[status]}</Badge>
}

export function ReversalStatusBadge({ status }: { status: ReversalStatus }) {
  return <Badge size="sm" variant={status === "reversed" ? "success" : status === "pending_reversal" ? "warning" : "secondary"}>{REVERSAL_STATUS_LABELS[status]}</Badge>
}

export function AppealDetailsContent({ appeal, timezone, onDirtyChange, presentation = "sheet", allowSupplement = false }: { appeal: Appeal; timezone: string; onDirtyChange?: (dirty: boolean) => void; presentation?: "sheet" | "workspace"; allowSupplement?: boolean }) {
  const supplementRemaining = formatSupplementRemaining(appeal.supplementRemainingSeconds)
  const { organizationId } = useOrganization()
  const appealState = useClaimAppeals()
  const [supplementNote, setSupplementNote] = useState("")
  const [supplementFiles, setSupplementFiles] = useState<File[]>([])
  const [supplementError, setSupplementError] = useState("")
  const [supplementSubmitting, setSupplementSubmitting] = useState(false)
  const supplementInputRef = useRef<HTMLInputElement>(null)
  const [relatedKind, setRelatedKind] = useState<RelatedDetailKind>("waybill")
  const [relatedOpen, setRelatedOpen] = useState(false)
  const relatedTriggerRef = useRef<HTMLButtonElement | null>(null)
  const backButtonRef = useRef<HTMLButtonElement | null>(null)
  const { title: relatedTitle, description: relatedDescription, placeholder: relatedPlaceholder } = relatedDetailCopy(relatedKind, appeal.claimType)
  function openRelated(kind: RelatedDetailKind, trigger: HTMLButtonElement) {
    relatedTriggerRef.current = trigger
    setRelatedKind(kind)
    setRelatedOpen(true)
    if (presentation === "sheet") requestAnimationFrame(() => backButtonRef.current?.focus())
  }
  function closeRelated() {
    setRelatedOpen(false)
    if (presentation === "sheet") requestAnimationFrame(() => relatedTriggerRef.current?.focus())
  }
  function changeSupplementNote(value: string) {
    setSupplementNote(value)
    setSupplementError("")
    onDirtyChange?.(Boolean(value.trim() || supplementFiles.length))
  }
  function changeSupplementFiles(next: File[]) {
    if (next.length > 5) { setSupplementError("最多上传 5 个补充材料"); return }
    setSupplementFiles(next)
    setSupplementError("")
    onDirtyChange?.(Boolean(supplementNote.trim() || next.length))
  }
  function submitSupplement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!allowSupplement) { setSupplementError("无补充材料操作权限"); return }
    if (supplementSubmitting) return
    setSupplementSubmitting(true)
    let previewFiles: { name: string; size: number; type: string; previewUrl: string }[] = []
    try {
      validateAppealMaterials(supplementFiles)
      previewFiles = supplementFiles.map((file) => ({ name: file.name, size: file.size, type: file.type, previewUrl: URL.createObjectURL(file) }))
      const next = supplementAppeal(appealState, appeal.id, organizationId, supplementNote, previewFiles, "John Smith", new Date().toISOString())
      updateClaimAppeals(() => next)
      setSupplementNote("")
      setSupplementFiles([])
      setSupplementError("")
      onDirtyChange?.(false)
      toast.success("补充材料已提交", { description: "申诉详情已刷新，状态已更新为审核中。" })
    } catch (cause) {
      previewFiles.forEach((file) => URL.revokeObjectURL(file.previewUrl))
      setSupplementError(cause instanceof Error ? cause.message : "提交失败，请重试")
    } finally { setSupplementSubmitting(false) }
  }
  const canSubmitSupplement = allowSupplement && canSupplementAppeal(appeal)
  const hasSupplementReason = Boolean(appeal.supplementReason?.trim())
  const hasSupplementDescription = Boolean(appeal.supplementDescription?.trim())
  const hasSupplementDescriptionAttachments = Boolean(appeal.supplementDescriptionAttachments?.length)
  const supplementSection = appeal.status === "supplement_required" ? <section className="@container/supplement flex min-w-0 flex-col gap-3 rounded-lg border p-4" aria-labelledby="supplement-heading">
    <div className="flex flex-wrap items-center gap-3">
      <h3 id="supplement-heading" className="shrink-0 text-base font-medium">补充材料</h3>
      {allowSupplement && <Alert variant="destructive" className="min-w-0 basis-72 flex-1 border-0 bg-transparent px-0 py-0"><AlertCircleIcon /><AlertTitle className="text-[13px] font-normal">请在剩余时间内提交补充材料。仅1次补充机会，请注意材料的完整性。</AlertTitle></Alert>}
    </div>
    <div className="grid min-w-0 gap-4">
      <div className={cn("grid min-w-0 content-start gap-x-4 gap-y-3", hasSupplementReason && "@min-[380px]/supplement:grid-cols-2")}>
        {hasSupplementReason && <Info label="要求补件原因">{appeal.supplementReason}</Info>}
        <Info label="补充材料截止时间"><span className="flex flex-wrap items-center gap-x-2">{displayTime(appeal.supplementDueAt, timezone)}{supplementRemaining && <span className="text-destructive">{supplementRemaining}</span>}</span></Info>
        {hasSupplementDescription && <div className="col-span-full"><Info label="要求补件说明">{appeal.supplementDescription}</Info></div>}
        {hasSupplementDescriptionAttachments && <div className="col-span-full"><AppealMaterials title="要求补件说明附件" files={appeal.supplementDescriptionAttachments ?? []} size="compact" /></div>}
      </div>
      {canSubmitSupplement && <form onSubmit={submitSupplement} className="flex min-w-0 flex-col gap-3">
        <FieldGroup className="gap-3">
          <Field>
            <FieldLabel htmlFor="supplement-note">补充说明</FieldLabel>
            <div className="relative w-full"><Textarea id="supplement-note" rows={3} maxLength={500} value={supplementNote} onChange={(event) => changeSupplementNote(event.target.value)} className="h-[86px] min-h-0 resize-none overflow-y-auto pb-8" placeholder="说明补充材料与原申诉的关系（选填）" /><span className="pointer-events-none absolute right-3 bottom-2 text-xs tabular-nums text-muted-foreground" aria-live="polite">{supplementNote.length}/500 字</span></div>
          </Field>
          <Field data-invalid={Boolean(supplementError && !supplementFiles.length)}>
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1"><FieldLabel htmlFor="supplement-files">新增材料<span className="text-destructive" aria-hidden="true">*</span></FieldLabel><FieldDescription id="supplement-files-hint" className="text-xs">支持图片、文档或视频；最多5个。</FieldDescription></div>
            <Input ref={supplementInputRef} id="supplement-files" type="file" multiple accept=".jpg,.jpeg,.png,.mp4,.mov,.pdf,.doc,.docx,.xls,.xlsx" className="sr-only" tabIndex={-1} aria-required aria-invalid={Boolean(supplementError && !supplementFiles.length)} aria-describedby="supplement-files-hint" onChange={(event) => { changeSupplementFiles([...supplementFiles, ...Array.from(event.target.files ?? [])]); event.target.value = "" }} />
            <div className="flex flex-wrap items-end justify-between gap-3"><ul className="flex flex-wrap gap-3">{supplementFiles.map((file, index) => { const Icon = file.type.startsWith("image/") ? ImageIcon : file.type.startsWith("video/") ? VideoIcon : FileTextIcon; return <li key={`${file.name}-${file.lastModified}-${index}`} className="relative flex size-20 min-w-0 flex-col items-center justify-center gap-2 rounded-lg border bg-muted/20 p-2 text-center"><Button type="button" size="icon-xs" variant="ghost" className="absolute top-1 right-1 rounded-full bg-muted" aria-label={`移除 ${file.name}`} onClick={() => changeSupplementFiles(supplementFiles.filter((_, fileIndex) => fileIndex !== index))}><XIcon /></Button><Icon className="size-7 text-muted-foreground" aria-hidden="true" /><span className="w-full truncate text-xs" title={file.name}>{file.name}</span></li> })}{supplementFiles.length < 5 && <li><Button type="button" variant="outline" className="flex size-20 flex-col gap-2 border-dashed" aria-label={`上传补充材料，已上传 ${supplementFiles.length} 个，最多 5 个`} onClick={() => supplementInputRef.current?.click()}><PlusIcon aria-hidden="true" />上传附件</Button></li>}</ul><Button type="submit" disabled={supplementSubmitting || !supplementFiles.length}>{supplementSubmitting ? "提交中…" : "确认提交"}</Button></div>
          </Field>
        </FieldGroup>
        {supplementError && <FieldError role="alert">{supplementError}</FieldError>}
      </form>}
    </div>
  </section> : null
  const appealContent = <div className="flex h-full min-h-0 flex-1 flex-col gap-4">
    <header className="flex flex-col gap-0.5 px-[30px] pt-[30px] pb-2">
      <h2 className="text-base font-medium">理赔申诉详情 · {appeal.id}</h2>
    </header>
    <div className="@container/appeal-detail min-h-0 flex-1">
      <div className="h-full min-h-0 overflow-y-auto px-[30px] pb-[30px] @min-[680px]/appeal-detail:overflow-hidden">
        <div className="grid min-w-0 gap-6 @min-[680px]/appeal-detail:h-full @min-[680px]/appeal-detail:min-h-0 @min-[680px]/appeal-detail:grid-cols-2">
        <div role="region" aria-label="申诉与理赔信息" tabIndex={0} className="flex min-w-0 flex-col gap-8 border-b pb-6 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring/35 @min-[680px]/appeal-detail:min-h-0 @min-[680px]/appeal-detail:overflow-y-auto @min-[680px]/appeal-detail:overscroll-contain @min-[680px]/appeal-detail:border-r @min-[680px]/appeal-detail:border-b-0 @min-[680px]/appeal-detail:pr-6">
          <section className="flex min-w-0 flex-col gap-4" aria-labelledby="appeal-info-heading">
            <h3 id="appeal-info-heading" className="text-base font-medium">申诉信息</h3>
            <div className="grid gap-4 @min-[360px]/appeal-detail:grid-cols-2">
              <Info label="申诉工单号">{appeal.id}</Info>
              <Info label="审核状态"><AppealStatusBadge status={appeal.status} /></Info>
              <Info label="创建时间">{displayTime(appeal.submittedAt, timezone)}</Info>
              <Info label="提交人">{appeal.submittedBy}</Info>
              <Info label="处理人">{appeal.handler}</Info>
            </div>
            <div><p className="mb-1 text-xs text-muted-foreground">申诉理由</p><p className="whitespace-pre-wrap break-words text-sm">{appeal.reason || "—"}</p></div>
            <AppealMaterials title="申诉材料" files={appeal.materials} />
            <div className="grid gap-4 @min-[360px]/appeal-detail:grid-cols-2">
              <Info label="红冲状态"><ReversalStatusBadge status={appeal.reversalStatus} /></Info>
              {appeal.reversalStatus !== "not_required" && <Info label="红冲账单号">{appeal.reversalBillId}</Info>}
            </div>
          </section>
          <section className="flex min-w-0 flex-col gap-4 border-t pt-6" aria-labelledby="claim-info-heading">
            <h3 id="claim-info-heading" className="text-base font-medium">理赔信息</h3>
            <div className="grid gap-4 @min-[360px]/appeal-detail:grid-cols-2">
              <Info label="派费账单编号">{appeal.billId}</Info>
              <Info label="账单生成时间">{displayTime(appeal.billCreatedAt, timezone)}</Info>
              <Info label="账单确认状态">{appeal.billConfirmationStatus ? BILL_LABELS[appeal.billConfirmationStatus] : "—"}</Info>
              <Info label="申诉运单号" labelAction={<Button type="button" variant="ghost" size="icon-xs" aria-label={`查看运单 ${appeal.waybillNo} 详情`} onClick={(event) => openRelated("waybill", event.currentTarget)}><EyeIcon /></Button>}>{appeal.waybillNo}</Info>
              <Info label="理赔类型" labelAction={<Button type="button" variant="ghost" size="icon-xs" aria-label={`查看运单 ${appeal.waybillNo} 的问题件详情`} onClick={(event) => openRelated("issue", event.currentTarget)}><EyeIcon /></Button>}>{appeal.claimType}</Info>
              <Info label="费用合计_未税">{money(appeal.claimCents)} USD</Info>
              <Info label="车队">{appeal.fleet}</Info>
              <Info label="快递员">{appeal.courier}</Info>
              <Info label="快递员 ID">{appeal.courierId}</Info>
            </div>
          </section>
        </div>
        <div role="region" aria-label="补充材料与申诉记录" tabIndex={0} className="flex min-w-0 flex-col gap-8 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring/35 @min-[680px]/appeal-detail:min-h-0 @min-[680px]/appeal-detail:overflow-y-auto @min-[680px]/appeal-detail:overscroll-contain @min-[680px]/appeal-detail:pb-6">
          {supplementSection}
          <section className="flex min-w-0 flex-col gap-4" aria-labelledby="appeal-history-heading">
            <h3 id="appeal-history-heading" className="text-base font-medium">申诉记录</h3>
            <ol className="audit-timeline" aria-label="申诉记录">{[...appeal.events].sort((a, b) => b.time.localeCompare(a.time)).map((event, index) => <li key={event.id} className="audit-timeline__item" data-latest={index === 0}><div className="audit-timeline__track" aria-hidden="true"><span className="audit-timeline__node" data-tone={/不通过/.test(event.title) ? "destructive" : /通过/.test(event.title) ? "success" : "neutral"} /></div><div className="audit-timeline__content"><div className="audit-timeline__heading"><h4>{event.title}</h4>{index === 0 && <Badge size="sm" variant="secondary">最新</Badge>}</div><div className="audit-timeline__meta"><time dateTime={event.time}>{displayTime(event.time, timezone)}</time><span>· 操作人：{event.actor}</span></div>{event.reasonType && <p className="text-xs">原因类型：{event.reasonType}</p>}{event.note && <p className="audit-timeline__notes whitespace-pre-wrap break-words">{event.noteLabel ? `${event.noteLabel}：` : ""}{event.note}</p>}{event.materials && event.materials.length > 0 && <AppealMaterials title="提交材料" files={event.materials} size="timeline" />}</div></li>)}</ol>
          </section>
        </div>
        </div>
      </div>
    </div>
  </div>
  if (presentation === "sheet") return <div className="relative min-h-0 flex-1 overflow-hidden">
    <SheetTitle className="sr-only">{relatedOpen ? `${relatedTitle} · ${appeal.waybillNo}` : `理赔申诉详情 · ${appeal.id}`}</SheetTitle>
    <SheetDescription className="sr-only">{relatedOpen ? relatedDescription : `申诉单 ${appeal.id} 的详情`}</SheetDescription>
    <div className={cn("absolute inset-0 min-h-0 transition-transform duration-200 ease-in-out motion-reduce:transition-none", relatedOpen ? "-translate-x-full" : "translate-x-0")} aria-hidden={relatedOpen} inert={relatedOpen}>
      {appealContent}
    </div>
    <div className={cn("absolute inset-0 min-h-0 transition-transform duration-200 ease-in-out motion-reduce:transition-none", relatedOpen ? "translate-x-0" : "translate-x-full")} aria-hidden={!relatedOpen} inert={!relatedOpen}>
      <div className="flex h-full min-h-0 flex-col gap-4">
        <SheetHeader className="gap-3 px-[30px] pt-[30px] pb-2">
          <div><Button ref={backButtonRef} type="button" variant="outline" size="sm" onClick={closeRelated}><ArrowLeftIcon data-icon="inline-start" />返回申诉详情</Button></div>
          <div><h2 className="text-base font-medium">{relatedTitle} · {appeal.waybillNo}</h2><p className="text-sm text-muted-foreground">{relatedDescription}</p></div>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-[30px] pb-[30px] pt-6">
          <p className="text-sm text-muted-foreground">{relatedPlaceholder}</p>
        </div>
      </div>
    </div>
  </div>
  return <>{appealContent}<Sheet open={relatedOpen} onOpenChange={(open) => { if (!open) closeRelated() }}>
    <SheetContent className="w-full data-[side=right]:sm:max-w-lg">
      <SheetHeader className="px-[30px] pt-[30px] pb-2">
        <SheetTitle>{relatedTitle} · {appeal.waybillNo}</SheetTitle>
        <SheetDescription>{relatedDescription}</SheetDescription>
      </SheetHeader>
      <div className="min-h-0 flex-1 px-[30px] pb-[30px] pt-6"><p className="text-sm text-muted-foreground">{relatedPlaceholder}</p></div>
    </SheetContent>
  </Sheet></>
}

function Info({ label, labelAction, children }: { label: string; labelAction?: React.ReactNode; children: React.ReactNode }) { return <div className="flex min-w-0 flex-col gap-1"><span className="flex items-center gap-1 text-xs text-muted-foreground"><span>{label}</span>{labelAction}</span><span className="break-words text-sm tabular-nums">{children || "—"}</span></div> }

function AppealForm({ panel, bill, onClose, onDone, onDirtyChange, allowCreate }: { panel: AppealPanel; bill: NonNullable<ReturnType<typeof useBills>["bills"][number]>; onClose: () => void; onDone: (appealId: string) => void; onDirtyChange: (value: boolean) => void; allowCreate: boolean }) {
  const { organizationId, organization } = useOrganization()
  const state = useClaimAppeals()
  const timezone = useTimezone()
  const now = new Date().toISOString()
  const epssClaims = queryMockEpssBillClaimDetails(bill.id, organizationId, state.appeals, now)
  const row = queryMockEpssSingleClaim(bill.id, organizationId, state.appeals, now, panel.waybillNo, panel.claimType ?? "")
  const [note, setNote] = useState("")
  const [files, setFiles] = useState<File[]>([])
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [error, setError] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [relatedKind, setRelatedKind] = useState<RelatedDetailKind>("waybill")
  const [relatedOpen, setRelatedOpen] = useState(false)
  const relatedTriggerRef = useRef<HTMLButtonElement | null>(null)
  const backButtonRef = useRef<HTMLButtonElement | null>(null)
  const eligibility = row?.eligibility ?? { canAppeal: false, deadlineAt: "", reasonCode: "WAYBILL_NOT_FOUND" as const, reason: "该派费账单的理赔明细下无此运单" }
  const deadline = eligibility.deadlineAt
  const appealRemaining = formatRemainingDuration(eligibility.remainingSeconds)
  const { title: relatedTitle, description: relatedDescription, placeholder: relatedPlaceholder } = relatedDetailCopy(relatedKind, row?.type ?? "—")
  function openRelated(kind: RelatedDetailKind, trigger: HTMLButtonElement) {
    relatedTriggerRef.current = trigger
    setRelatedKind(kind)
    setRelatedOpen(true)
    requestAnimationFrame(() => backButtonRef.current?.focus())
  }
  function closeRelated() {
    setRelatedOpen(false)
    requestAnimationFrame(() => relatedTriggerRef.current?.focus())
  }
  function changeNote(value: string) { setNote(value); setError(""); onDirtyChange(Boolean(value.trim() || files.length)) }
  function changeFiles(next: File[]) {
    if (next.length > 5) { setError("最多上传 5 个申诉材料"); return }
    setFiles(next); setError(""); onDirtyChange(Boolean(note.trim() || next.length))
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!allowCreate) { setError("无发起申诉操作权限"); return }
    if (!row) { setError("该派费账单的理赔明细下无此运单"); return }
    setSubmitting(true)
    let previewFiles: { name: string; size: number; type: string; previewUrl: string }[] = []
    try {
      validateAppealMaterials(files)
      previewFiles = files.map((file) => ({ name: file.name, size: file.size, type: file.type, previewUrl: URL.createObjectURL(file) }))
      const now = new Date().toISOString()
      const result = createAppeal(state, bill, organizationId, row.id, epssClaims.rows, row.type, row.cents, row.driver, row.driverId, note, previewFiles, "John Smith", now)
      updateClaimAppeals(() => result.state)
      toast.success("申诉已提交", { description: `申诉单号：${result.appeal.id}` })
      onDirtyChange(false); onDone(result.appeal.id)
    } catch (cause) { previewFiles.forEach((file) => URL.revokeObjectURL(file.previewUrl)); setError(cause instanceof Error ? cause.message : "提交失败，请重试") }
    finally { setSubmitting(false) }
  }
  return <div className="relative min-h-0 flex-1 overflow-hidden">
    <SheetTitle className="sr-only">{relatedOpen ? `${relatedTitle} · ${panel.waybillNo}` : `发起理赔申诉 · ${panel.waybillNo}`}</SheetTitle>
    <SheetDescription className="sr-only">{relatedOpen ? relatedDescription : `为运单 ${panel.waybillNo} 发起理赔申诉`}</SheetDescription>
    <form onSubmit={submit} className={cn("absolute inset-0 flex min-h-0 flex-col transition-transform duration-200 ease-in-out motion-reduce:transition-none", relatedOpen ? "-translate-x-full" : "translate-x-0")} aria-hidden={relatedOpen} inert={relatedOpen}>
    <SheetHeader className="gap-3 px-[30px] pt-[30px] pb-4"><h2 className="flex flex-wrap items-center gap-2 text-base font-medium text-foreground">发起理赔申诉<Badge size="md" variant="secondary" className="tabular-nums">{panel.waybillNo}</Badge></h2><p className="flex items-start gap-2 rounded-lg bg-muted px-3 py-3 text-left text-sm text-destructive"><AlertCircleIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" /><span>仅1次申诉机会，提交后不可撤回或修改。提交后由质控仲裁审核，请耐心等待。</span></p></SheetHeader>
    <div className="min-h-0 flex-1 overflow-y-auto px-[30px] pb-[30px]"><div className="flex flex-col gap-6">
      {!eligibility.canAppeal && <Alert variant="destructive"><AlertCircleIcon /><AlertTitle>当前不可发起申诉</AlertTitle><AlertDescription>{eligibility.reason}</AlertDescription></Alert>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Info label="派费账单编号">{bill.id}</Info>
        <Info label="所属车队">{organization.name}</Info>
        <Info label="账单生成时间">{formatDateTime(bill.createdAt, { timeZone: timezone })}</Info>
        <Info label="申诉运单号" labelAction={<Button type="button" variant="ghost" size="icon-xs" aria-label={`查看运单 ${panel.waybillNo} 详情`} onClick={(event) => openRelated("waybill", event.currentTarget)}><EyeIcon /></Button>}>{panel.waybillNo}</Info>
        <Info label="快递员">{row?.driver}</Info>
        <Info label="邮编">{row?.zip}</Info>
        <Info label="理赔类型" labelAction={<Button type="button" variant="ghost" size="icon-xs" aria-label={`查看运单 ${panel.waybillNo} 的问题件详情`} onClick={(event) => openRelated("issue", event.currentTarget)}><EyeIcon /></Button>}>{row?.type}</Info>
        <Info label="是否可申诉"><AppealEligibilityBadge eligibility={eligibility} /></Info>
        <Info label="申诉截止时间"><span className="flex flex-wrap items-center gap-x-2">{displayTime(deadline, timezone)}{appealRemaining && <span className="text-destructive">剩余 {appealRemaining}</span>}</span></Info>
        <Info label="含税">否</Info>
        <Info label="税率">{bill.taxRate}%</Info>
        <Info label="申报货值(USD)">{row ? money(row.declaredCents) : "—"}</Info>
        <Info label="结算重量(kg)">{row ? row.kg.toFixed(3) : "—"}</Info>
        <Info label="费用合计_未税">{row ? `${money(row.cents)} USD` : "—"}</Info>
      </div>
      <FieldGroup><Field data-invalid={Boolean(error && (!note.trim() || note.length > 500))}><FieldLabel htmlFor="appeal-note">申诉理由<span className="text-destructive" aria-hidden="true">*</span></FieldLabel><div className="relative w-full"><Textarea id="appeal-note" rows={5} maxLength={500} value={note} onChange={(event) => changeNote(event.target.value)} className="resize-none pb-8" aria-required aria-invalid={Boolean(error && (!note.trim() || note.length > 500))} placeholder="请说明申诉原因" /><span className="pointer-events-none absolute right-3 bottom-2 text-xs tabular-nums text-muted-foreground" aria-live="polite">{note.length}/500 字</span></div></Field>
        <Field data-invalid={Boolean(error && !files.length)}>
          <FieldLabel htmlFor="appeal-files">申诉材料<span className="text-destructive" aria-hidden="true">*</span></FieldLabel>
          <FieldDescription id="appeal-files-hint">支持图片、文档或视频；最多5个。图片 ≤10 MB，视频 ≤100 MB，文档 ≤20 MB。</FieldDescription>
          <Input ref={fileInputRef} id="appeal-files" type="file" multiple accept=".jpg,.jpeg,.png,.mp4,.mov,.pdf,.doc,.docx,.xls,.xlsx" className="sr-only" tabIndex={-1} aria-required aria-invalid={Boolean(error && !files.length)} aria-describedby="appeal-files-hint" onChange={(event) => { changeFiles([...files, ...Array.from(event.target.files ?? [])]); event.target.value = "" }} />
          <ul className="flex flex-wrap gap-3">{files.map((file, index) => { const Icon = file.type.startsWith("image/") ? ImageIcon : file.type.startsWith("video/") ? VideoIcon : FileTextIcon; return <li key={`${file.name}-${file.lastModified}-${index}`} className="relative flex size-28 min-w-0 flex-col items-center justify-center gap-2 rounded-lg border bg-muted/20 p-2 text-center"><Button type="button" size="icon-xs" variant="ghost" className="absolute top-1 right-1 rounded-full bg-muted" aria-label={`移除 ${file.name}`} onClick={() => changeFiles(files.filter((_, fileIndex) => fileIndex !== index))}><XIcon /></Button><Icon className="size-7 text-muted-foreground" aria-hidden="true" /><span className="w-full truncate text-xs" title={file.name}>{file.name}</span></li> })}{files.length < 5 && <li><Button type="button" variant="outline" className="flex size-28 flex-col gap-2 border-dashed" aria-label={`上传材料，已上传 ${files.length} 个，最多 5 个`} onClick={() => fileInputRef.current?.click()}><PlusIcon aria-hidden="true" />上传附件</Button></li>}</ul>
        </Field></FieldGroup>
      {error && <FieldError role="alert">{error}</FieldError>}
    </div></div>
    <SheetFooter className="flex-row justify-end border-t px-[30px] py-[18px]"><Button type="button" variant="outline" onClick={onClose}>取消</Button><Button type="submit" disabled={submitting || !eligibility.canAppeal}>{submitting ? "提交中…" : "提交申诉"}</Button></SheetFooter>
    </form>
    <div className={cn("absolute inset-0 min-h-0 transition-transform duration-200 ease-in-out motion-reduce:transition-none", relatedOpen ? "translate-x-0" : "translate-x-full")} aria-hidden={!relatedOpen} inert={!relatedOpen}>
      <div className="flex h-full min-h-0 flex-col gap-4">
        <SheetHeader className="gap-3 px-[30px] pt-[30px] pb-2">
          <div><Button ref={backButtonRef} type="button" variant="outline" size="sm" onClick={closeRelated}><ArrowLeftIcon data-icon="inline-start" />返回发起申诉</Button></div>
          <div><h2 className="text-base font-medium">{relatedTitle} · {panel.waybillNo}</h2><p className="text-sm text-muted-foreground">{relatedDescription}</p></div>
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-[30px] pb-[30px] pt-6">
          <p className="text-sm text-muted-foreground">{relatedPlaceholder}</p>
        </div>
      </div>
    </div>
  </div>
}

export function AppealSheet({ panel, onChange, onClose, onComplete }: { panel: AppealPanel | null; onChange: (next: AppealPanel) => void; onClose: () => void; onComplete?: (appealId: string) => void }) {
  const access = useClaimAppealAccess()
  const bills = useBills()
  const state = useClaimAppeals()
  const timezone = useTimezone()
  const { organizationId } = useOrganization()
  const [dirty, setDirty] = useState(false)
  const [confirmClose, setConfirmClose] = useState(false)
  if (!panel) return null
  const bill = bills.bills.find((item) => item.id === panel.billId)
  const appeal = getMockEpssAppealDetail(state, organizationId, panel.appealId)
  const title = panel.mode === "create" ? "发起理赔申诉" : "理赔申诉详情"
  function requestClose() { if (dirty) setConfirmClose(true); else onClose() }
  return <><Sheet open onOpenChange={(open) => { if (!open) requestClose() }}><SheetContent className={cn("w-full max-sm:data-[side=right]:w-full gap-0 border border-border shadow-none", panel.mode === "detail" ? "data-[side=right]:sm:w-[min(76rem,calc(100vw-3rem))] data-[side=right]:sm:max-w-[min(76rem,calc(100vw-3rem))]" : "data-[side=right]:sm:max-w-[min(60rem,calc(100vw-3rem))]")} aria-label={title}>
    {panel.mode === "detail" && appeal ? <AppealDetailsContent key={appeal.id} appeal={appeal} timezone={timezone} onDirtyChange={setDirty} allowSupplement={access.canBillSupplement} /> : bill && panel.mode === "create" && access.canCreate ? <AppealForm key={`${panel.mode}-${panel.billId}-${panel.waybillNo}-${panel.claimType}`} panel={panel} bill={bill} onClose={requestClose} onDone={(appealId) => onComplete ? onComplete(appealId) : onChange({ ...panel, mode: "detail", appealId })} onDirtyChange={setDirty} allowCreate={access.canCreate} /> : <><SheetHeader><SheetTitle>{title}</SheetTitle><SheetDescription>{panel.mode === "create" && !access.canCreate ? "无发起申诉操作权限。" : "申诉数据不存在或不属于当前 DSP。"}</SheetDescription></SheetHeader><div className="px-[30px]"><Button variant="outline" onClick={onClose}>返回</Button></div></>}
  </SheetContent></Sheet>
    <AlertDialog open={confirmClose} onOpenChange={setConfirmClose}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>放弃未提交的内容？</AlertDialogTitle><AlertDialogDescription>填写的说明和选择的材料将会丢失。</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>继续填写</AlertDialogCancel><AlertDialogAction variant="destructive" onClick={() => { setDirty(false); setConfirmClose(false); onClose() }}>放弃修改</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </>
}
