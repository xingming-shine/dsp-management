import { DataCockpit } from "@/features/data-cockpit/components/data-cockpit"
import { AssessmentCockpit } from "@/features/message-center/assessment-cockpit"
import { MESSAGE_DEMO_ENABLED } from "@/features/message-center/demo-types"

export default async function DataCockpitPage({ searchParams }: { searchParams: Promise<{ assessmentMessage?: string | string[] }> }) {
  const { assessmentMessage } = await searchParams
  if (MESSAGE_DEMO_ENABLED && typeof assessmentMessage === "string") return <AssessmentCockpit messageId={assessmentMessage} />
  return <DataCockpit />
}
