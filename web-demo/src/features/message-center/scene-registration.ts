import { isDeepStrictEqual } from "node:util"
import type { SystemMessageRule } from "./demo-types"
import { emptyScene, sceneError, sceneOf, sceneRegistration, type Scene } from "./message-scene"

export type RegistrationGrant = {
  appCode: string
  sourceSystem: string
  sceneCodes: string[]
  driverDetails?: string[]
  // Agreed at onboarding, kept outside both API payloads and management forms.
  presentation?: Record<string, Partial<Pick<Scene, "cards" | "web" | "app" | "detail">>>
}

export class RegistrationError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

function check(condition: unknown, message: string, status = 400): asserts condition {
  if (!condition) throw new RegistrationError(status, message)
}

function fieldsOnly(value: unknown, allowed: string[]): value is Record<string, unknown> {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).every((key) => allowed.includes(key))
  )
}

export function parseRegistration(input: unknown, grant: RegistrationGrant): Scene {
  check(
    fieldsOnly(input, [
      "sourceSystem",
      "sceneCode",
      "sceneName",
      "variables",
      "metrics",
      "supportDriverDetail",
      "driverMetrics",
    ]),
    "注册仅接收来源、场景信息及四组定义。",
  )
  const {
    sourceSystem,
    sceneCode,
    sceneName,
    variables = [],
    metrics = [],
    supportDriverDetail,
    driverMetrics = [],
  } = input
  check(
    typeof sourceSystem === "string" &&
      typeof sceneCode === "string" &&
      typeof sceneName === "string" &&
      typeof supportDriverDetail === "boolean" &&
      Array.isArray(variables) &&
      Array.isArray(metrics) &&
      Array.isArray(driverMetrics),
    "请检查场景信息、分组和司机明细开关。",
  )
  check(grant.sourceSystem === sourceSystem && grant.sceneCodes.includes(sceneCode), "来源或场景未授权。", 403)
  const scene: Scene = {
    ...emptyScene,
    sceneCode,
    sourceSystem,
    name: sceneName.trim(),
    variables,
    metrics,
    supportDriverDetail,
    driverMetrics,
  }
  const problem = sceneError(scene)
  check(!problem, problem ?? "注册定义无效。")
  return scene
}

export function initialPresentation(scene: Scene, grant: RegistrationGrant): Scene {
  const agreed = grant.presentation?.[scene.sceneCode]
  const detail = scene.supportDriverDetail ? (agreed?.detail ?? "driver-custom") : "none"
  if (scene.supportDriverDetail && detail !== "driver-custom") {
    check(detail !== "none" && grant.driverDetails?.includes(detail), "未授权该场景的司机明细访问权限。", 403)
  }
  const bound: Scene = {
    ...scene,
    cards: agreed?.cards ?? [],
    web: agreed?.web ?? "none",
    app: agreed?.app ?? "none",
    detail,
  }
  check(!sceneError(bound), "请核对接入时约定的指标和跳转目标。")
  return bound
}

export function registrationChange(rule: SystemMessageRule | undefined, next: Scene) {
  if (!rule) return "CREATED"
  const current = sceneOf(rule)
  check(current.sourceSystem === next.sourceSystem, "当前应用已使用该场景编码。", 409)
  if (isDeepStrictEqual(sceneRegistration(current), sceneRegistration(next))) return "UNCHANGED"
  // Registered names are template tokens. Changes to group membership also break existing senders.
  for (const key of ["variables", "metrics", "driverMetrics"] as const) {
    check(
      current[key].length === next[key].length &&
        current[key].every(({ code, name }, i) => code === next[key][i].code && name === next[key][i].name),
      "字段组、编码、名称或顺序发生变化，请使用新场景编码。",
      409,
    )
  }
  return "UPDATED"
}
