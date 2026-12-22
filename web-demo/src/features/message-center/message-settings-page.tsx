"use client"

import { useSearchParams } from "next/navigation"
import { useState } from "react"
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

export function MessageSettingsPage() {
  const initialTab = useSearchParams().get("tab") === "feedback" ? "feedback" : "system"
  const catalog = useDemoView<DemoCatalog>("view=catalog")
  const subjects = useDemoView<ManagedMessageSubject[]>("view=subjects", true)
  const [revision, setRevision] = useState(0)
  async function reset() {
    try {
      await runDemoAction({ action: "reset" })
      setRevision((value) => value + 1)
      toast.success("演示数据已重置")
    } catch (reason) {
      toast.error(reason instanceof Error ? reason.message : "暂时无法重置演示。")
    }
  }

  return (
    <Tabs defaultValue={initialTab} className="-mt-2 min-w-0 gap-4">
      <h1 className="sr-only">消息中心管理</h1>
      <div className="flex min-w-0 flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="min-w-24 flex-1 overflow-x-auto pb-2">
          <TabsList variant="line" aria-label="消息中心管理" className="w-max">
            <TabsTrigger value="system">系统消息</TabsTrigger>
            <TabsTrigger value="manual">人工消息</TabsTrigger>
            <TabsTrigger value="feedback">用户反馈</TabsTrigger>
            <TabsTrigger value="subjects">消息主体</TabsTrigger>
          </TabsList>
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2 pb-2">
          {catalog.data && <SystemMessageSimulation key={revision} catalog={catalog.data} />}
          <AlertDialog>
            <AlertDialogTrigger asChild><Button variant="outline" size="sm">重置演示数据</Button></AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader><AlertDialogTitle>重置演示数据</AlertDialogTitle><AlertDialogDescription>清空人工公告、已读、反馈和手动模拟记录，恢复默认配置、反馈对话样例和系统消息样例。</AlertDialogDescription></AlertDialogHeader>
              <AlertDialogFooter><AlertDialogCancel>取消</AlertDialogCancel><AlertDialogAction variant="destructive" onClick={() => void reset()}>重置演示</AlertDialogAction></AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
      {catalog.error ? <DemoViewError error={catalog.error} onRetry={catalog.reload} /> : null}
      {!catalog.data && !catalog.error ? <Skeleton className="h-40 w-full" aria-label="正在加载消息中心管理" /> : null}
      {catalog.data ? (
        <>
          <TabsContent value="system" className="min-w-0"><SystemMessageManagement key={revision} catalog={catalog.data} subjects={subjects.data} subjectsError={subjects.error} reloadSubjects={subjects.reload} /></TabsContent>
          <TabsContent value="manual" className="min-w-0"><ManualMessageManagement key={revision} catalog={catalog.data} /></TabsContent>
          <TabsContent value="feedback" className="min-w-0"><FeedbackHistory key={revision} catalog={catalog.data} /></TabsContent>
          <TabsContent value="subjects" className="min-w-0"><MessageSubjectManagement key={revision} {...subjects} /></TabsContent>
        </>
      ) : null}
    </Tabs>
  )
}
