import { acceptsCredentials, adminSession } from "@/features/message-center/admin-session"
import { MESSAGE_DEMO_ENABLED } from "@/features/message-center/demo-types"
import { mockSession } from "@/mocks/session"

function respond(status: number, error?: string) {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } })
}

async function sessionRequest(request: Request) {
  if (!MESSAGE_DEMO_ENABLED || !mockSession.systemRoleIds.length) return respond(403, "无权访问消息管理。")
  const origin = request.headers.get("origin")
  const url = new URL(request.url)
  if (!origin || (origin !== url.origin && origin !== `${url.protocol}//${request.headers.get("host")}`)) {
    return respond(403, "请从消息中心管理页面登录。")
  }
  const session = await adminSession()
  if (request.method === "DELETE") {
    session?.destroy()
    return respond(200)
  }
  if (!session) return respond(503, "消息管理尚未配置访问密码。")
  const input = await request.json().catch(() => null)
  if (!acceptsCredentials(input?.username, input?.password)) return respond(401, "账号或密码不正确，请重试。")
  session.authenticated = true
  await session.save()
  return respond(200)
}

export { sessionRequest as POST, sessionRequest as DELETE }
