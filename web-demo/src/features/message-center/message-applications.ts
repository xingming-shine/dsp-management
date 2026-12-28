// Both DSP clients belong to one application. The second tenant is for local isolation tests only.
export const DSP_APPLICATION = "DSP"
export const messageApplications = [
  { appCode: DSP_APPLICATION, name: "DSP 系统" },
  ...(process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_GOFO_MESSAGE_SANDBOX === "1"
    ? [{ appCode: "SANDBOX", name: "隔离测试应用" }] : []),
]

export const messagePages = {
  system: "system.messages.rules",
  manual: "system.messages.manual",
  subjects: "system.messages.subjects",
}

export type ManagedApplication = {
  appCode: string
  name: string
  system: boolean
  manual: boolean
  subjects: boolean
}
