import { Suspense } from "react"
import { notFound } from "next/navigation"
import { MESSAGE_DEMO_ENABLED } from "@/features/message-center/demo-types"
import { MessageSettingsPage } from "@/features/message-center/message-settings-page"
import { mockSession } from "@/mocks/session"

export default function Page() {
  if (!MESSAGE_DEMO_ENABLED || !mockSession.isSystemAdmin) notFound()
  return <Suspense><MessageSettingsPage /></Suspense>
}
