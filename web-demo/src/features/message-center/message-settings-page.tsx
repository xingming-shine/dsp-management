"use client"

import { useState, type ReactNode } from "react"
import { SmartphoneIcon } from "lucide-react"
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { mockSession } from "@/mocks/session"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Field, FieldLabel } from "@/components/ui/field"
import { ApplicationContext, useApplicationView } from "./application-context"
import { DSP_APPLICATION, type ManagedApplication } from "./message-applications"
import { useSearchParams } from "next/navigation"
import { toast } from "sonner"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { runDemoAction } from "./demo-client"
import type { DemoCatalog, ManagedMessageSubject } from "./demo-types"
import { FeedbackHistory } from "./feedback-history"
import { ManualMessageManagement } from "./manual-message-management"
import { DemoViewError } from "./message-inbox"
import { MessageSubjectManagement } from "./message-subject-management"
import { SystemMessageManagement, SystemMessageSimulation } from "./system-message-management"
import { useDemoView } from "./use-demo-view"
import { useManagementAccess } from "./management-access"

// A presentation-only choice. Keep it out of the connected application registry.
const driverPreview = { appCode: "DRIVER", name: "司机系统（模拟）" }
const selectionKey = `gofo:message-center:application:${mockSession.user.id}`

function initialSelection() {
  if (typeof window === "undefined") return DSP_APPLICATION
  try {
    return window.localStorage.getItem(selectionKey) || DSP_APPLICATION
  } catch {
    return DSP_APPLICATION
  }
}

export function MessageSettingsPage() {
  const params = useSearchParams()
  const [selection, setSelection] = useState(initialSelection)
  const [tab, setTab] = useState(params.get("tab"))
  const { data, error, reload } = useManagementAccess()
  if (error) return <DemoViewError error={error} onRetry={reload} />
  if (!data) return <Skeleton className="h-40 w-full" />
  const access = data.applications[0]
  if (!access) return <p>暂无消息中心管理权限</p>
  const apps = [...data.applications, driverPreview]
  const current = selection === driverPreview.appCode
    ? null
    : data.applications.find(app => app.appCode === selection) ?? access
  const available = (["system", "manual", "subjects"] as const).filter(page => access[page])
  const activeTab = available.find(page => page === tab) ?? available[0]

  function selectApplication(code: string) {
    setSelection(code)
    try {
      window.localStorage.setItem(selectionKey, code)
    } catch {
      // The selection still works when browser storage is unavailable.
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <h1 className="sr-only">GOFO 统一消息中心</h1>
      <Field orientation="horizontal" className="w-fit items-center">
        <FieldLabel htmlFor="managed-application">当前应用</FieldLabel>
        <Select value={current?.appCode ?? driverPreview.appCode} onValueChange={selectApplication}>
          <SelectTrigger id="managed-application" className="w-52"><SelectValue /></SelectTrigger>
          <SelectContent><SelectGroup>{apps.map(app =>
            <SelectItem key={app.appCode} value={app.appCode}>{app.name}</SelectItem>
          )}</SelectGroup></SelectContent>
        </Select>
      </Field>
      <Tabs key={available.join()} value={activeTab} onValueChange={setTab} className="-mt-2 min-w-0 gap-4">
        {current ? (
          <ApplicationContext.Provider key={current.appCode} value={current.appCode}>
            <ApplicationSettings access={current} />
          </ApplicationContext.Provider>
        ) : (
          <>
            <ApplicationHeader access={access} />
            <TabsContent value={activeTab}>
              <Empty className="min-h-72 border border-solid bg-card">
                <EmptyHeader>
                  <EmptyMedia variant="icon"><SmartphoneIcon /></EmptyMedia>
                  <EmptyTitle>司机系统暂未接入</EmptyTitle>
                </EmptyHeader>
              </Empty>
            </TabsContent>
          </>
        )}
      </Tabs>
    </div>
  )
}

function ApplicationHeader({ access, children }: { access: ManagedApplication; children?: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-wrap items-end justify-between gap-2">
      <TabsList variant="line" aria-label="消息中心管理">
        {access.system && <TabsTrigger value="system">系统消息</TabsTrigger>}
        {access.manual && <TabsTrigger value="manual">人工消息</TabsTrigger>}
        {access.subjects && <TabsTrigger value="subjects">消息主体</TabsTrigger>}
      </TabsList>
      {children}
    </div>
  )
}

function ApplicationSettings({ access }: { access: ManagedApplication }) {
  const catalog = useApplicationView<DemoCatalog>("view=management-catalog")
  const subjects = useApplicationView<ManagedMessageSubject[]>(access.system || access.subjects ? "view=subjects" : "", true)
  return (
    <>
      <ApplicationHeader access={access}>
        <div className="ml-auto flex flex-wrap items-center gap-2 pb-2">
          {access.system && catalog.data && <SystemMessageSimulation catalog={catalog.data} />}
          {access.system && access.manual && access.subjects && <ResetDemo application={access} />}
        </div>
      </ApplicationHeader>
      {catalog.error && <DemoViewError error={catalog.error} onRetry={catalog.reload} />}
      {!catalog.data && !catalog.error && <Skeleton className="h-40 w-full" />}
      {catalog.data && <>
        {access.system && <TabsContent value="system" className="min-w-0"><SystemMessageManagement catalog={catalog.data} subjects={subjects.data} subjectsError={subjects.error} reloadSubjects={subjects.reload} /></TabsContent>}
        {access.manual && <TabsContent value="manual" className="min-w-0"><ManualMessageManagement catalog={catalog.data} /></TabsContent>}
        {access.subjects && <TabsContent value="subjects" className="min-w-0"><MessageSubjectManagement {...subjects} /></TabsContent>}
      </>}
    </>
  )
}

export function FeedbackManagementPage() {
  const { data: access, error, reload } = useManagementAccess()
  const catalog = useDemoView<DemoCatalog>(access?.feedback ? "view=catalog" : "")
  if (error) return <DemoViewError error={error} onRetry={reload} />
  if (access && !access.feedback) return <p>暂无用户反馈管理权限</p>
  if (catalog.error) return <DemoViewError error={catalog.error} onRetry={catalog.reload} />
  if (!catalog.data) return <Skeleton className="h-40 w-full" />
  return <div className="flex min-w-0 flex-col gap-4">
    <div className="flex items-center justify-between">
      <h1 className="text-base font-medium">用户反馈管理</h1>
      {access?.permissions && <ResetDemo feedback />}
    </div>
    <FeedbackHistory catalog={catalog.data} canExport={Boolean(access?.exportFeedback)} />
  </div>
}

function ResetDemo({ application, feedback = false }: { application?: ManagedApplication; feedback?: boolean }) {
  async function reset() {
    try {
      await runDemoAction({ action: feedback ? "reset-feedback" : "reset" }, application?.appCode)
      toast.success("演示数据已重置")
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "暂时无法重置演示。")
    }
  }

  return <AlertDialog>
    <AlertDialogTrigger asChild><Button variant="outline" size="sm">重置演示数据</Button></AlertDialogTrigger>
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>重置演示数据</AlertDialogTitle>
        <AlertDialogDescription>
          {feedback ? "清空演示反馈并恢复反馈对话样例。" : `仅重置「${application?.name}」的消息配置和收件箱样例，清空该应用的手动模拟记录。`}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>取消</AlertDialogCancel>
        <AlertDialogAction variant="destructive" onClick={() => void reset()}>重置演示</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
}
