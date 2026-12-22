import { notFound, redirect } from "next/navigation"
import { MESSAGE_DEMO_ENABLED } from "@/features/message-center/demo-types"

// Old bookmarks and notification links open the drawer on the fleet home page.
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!MESSAGE_DEMO_ENABLED) notFound()
  const params = await searchParams
  const query = new URLSearchParams({ inbox: "1" })
  for (const key of ["org", "accountId", "messageId"]) {
    const value = params[key]
    if (typeof value === "string") query.set(key, value)
  }
  redirect("/?" + query)
}
