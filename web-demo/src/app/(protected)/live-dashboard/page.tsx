import { Alert, AlertTitle } from "@/components/ui/alert"
import { LiveDashboard } from "@/features/live-dashboard/components/live-dashboard"
import type { WorkMode } from "@/features/live-dashboard/mock-data"
import { MessageDemoError, openSystemMessage, withMessageStore } from "@/features/message-center/demo-service"
import { MESSAGE_DEMO_ENABLED } from "@/features/message-center/demo-types"
import { SystemMessageDestination } from "@/features/message-center/system-message-destination"

export default async function LiveDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ workMode?: string; org?: string; problemMessage?: string; exceptionMessage?: string }>
}) {
  const { workMode, org, problemMessage, exceptionMessage } = await searchParams
  const messageId = problemMessage ?? exceptionMessage
  if (MESSAGE_DEMO_ENABLED && typeof org === "string" && typeof messageId === "string") {
    let destination: ReturnType<typeof openSystemMessage>
    try {
      destination = await withMessageStore(() => openSystemMessage(org, messageId))
    } catch (error) {
      if (!(error instanceof MessageDemoError)) throw error
      return <Alert variant="destructive"><AlertTitle>{error.message}</AlertTitle></Alert>
    }
    const { record, details } = destination
    const type = problemMessage ? "problem-detail" : "driver-drill"
    if (record.system?.appAction !== type) {
      return <Alert variant="destructive"><AlertTitle>详情入口与消息类型不匹配</AlertTitle></Alert>
    }
    return <SystemMessageDestination key={record.id} message={record} problem={details?.problem} />
  }
  const initialWorkMode: WorkMode = workMode === "next-day" ? "next-day" : "same-day"
  return <LiveDashboard initialWorkMode={initialWorkMode} />
}
