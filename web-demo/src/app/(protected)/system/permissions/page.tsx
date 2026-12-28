import { MESSAGE_DEMO_ENABLED } from "@/features/message-center/demo-types"
import { hasAdminAccess } from "@/features/message-center/admin-session"
import { MessageAdmin } from "@/features/message-center/message-admin"
import { PermissionsDemo } from "@/features/system-management/permissions-demo"

export default async function Page() {
  if (!MESSAGE_DEMO_ENABLED) return <PermissionsDemo />
  return <MessageAdmin authenticated={await hasAdminAccess()}><PermissionsDemo /></MessageAdmin>
}
