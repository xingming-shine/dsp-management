import { Suspense } from "react"
import { notFound, redirect } from "next/navigation"
import { MESSAGE_DEMO_ENABLED } from "@/features/message-center/demo-types"
import { hasAdminAccess } from "@/features/message-center/admin-session"
import { MessageAdmin } from "@/features/message-center/message-admin"
import { mockSession } from "@/mocks/session"

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  if ((await searchParams).tab === "feedback") redirect("/system/user-feedback")
  if (!MESSAGE_DEMO_ENABLED || !mockSession.systemRoleIds.length) notFound()
  return <Suspense><MessageAdmin authenticated={await hasAdminAccess()} /></Suspense>
}
