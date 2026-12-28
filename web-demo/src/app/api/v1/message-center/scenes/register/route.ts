import { randomUUID, timingSafeEqual } from "node:crypto"
import { MESSAGE_DEMO_ENABLED } from "@/features/message-center/demo-types"
import { registerSystemScene, withMessageStore } from "@/features/message-center/demo-service"
import { RegistrationError, type RegistrationGrant } from "@/features/message-center/scene-registration"

// Prototype-only gateway adapter. Bind the application and allowed scenes to a server-side credential.
function serviceGrant(request: Request): RegistrationGrant {
  const bearer = /^Bearer ([^\s]+)$/i.exec(request.headers.get("Authorization") ?? "")?.[1]
  if (!bearer) throw new RegistrationError(401, "请提供业务服务凭证。")
  const config: unknown = JSON.parse(process.env.DSP_MESSAGE_REGISTRATION_GRANTS ?? "[]")
  if (!Array.isArray(config) || !config.length) throw new RegistrationError(503, "尚未配置场景注册服务。")
  const provided = Buffer.from(bearer)
  const matches = config.filter((item) => {
    if (typeof item?.token !== "string" || !item.token) return false
    const expected = Buffer.from(item.token)
    return provided.length === expected.length && timingSafeEqual(provided, expected)
  })
  if (!matches.length) throw new RegistrationError(401, "服务凭证无效。")
  const [grant] = matches
  if (
    matches.length !== 1 ||
    !Array.isArray(grant.sceneCodes) ||
    (grant.driverDetails !== undefined && !Array.isArray(grant.driverDetails))
  )
    throw new RegistrationError(403, "注册授权缺失或不唯一。")
  return {
    appCode: grant.appCode,
    sourceSystem: grant.sourceSystem,
    sceneCodes: grant.sceneCodes,
    driverDetails: grant.driverDetails,
    presentation: grant.presentation,
  }
}

const codes: Record<number, string> = {
  400: "INVALID_REGISTRATION",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  409: "REGISTRATION_CONFLICT",
  503: "SERVICE_UNAVAILABLE",
}

export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store" }
  if (!MESSAGE_DEMO_ENABLED) return new Response(null, { status: 404, headers })
  const requestId = randomUUID()
  try {
    const grant = serviceGrant(request)
    if (
      new URL(request.url).search ||
      request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json"
    ) {
      throw new RegistrationError(400, "使用 JSON 请求体，不接受查询参数。")
    }
    const input: unknown = await request.json().catch(() => null)
    const result = await withMessageStore(() => registerSystemScene(grant, input))
    return Response.json({ requestId, ...result }, { headers })
  } catch (error) {
    const { status, message } =
      error instanceof RegistrationError ? error : { status: 503, message: "场景注册服务暂时不可用。" }
    return Response.json({ requestId, code: codes[status], message, retryable: status === 503 }, { status, headers })
  }
}
