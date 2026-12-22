import { notFound } from "next/navigation"
import { MESSAGE_DEMO_ENABLED } from "@/features/message-center/demo-types"
import { DriverInboxPage } from "@/features/message-center/message-center-page"

export default function Page() {
  if (!MESSAGE_DEMO_ENABLED) notFound()
  return <DriverInboxPage />
}
