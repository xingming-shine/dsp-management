import { MESSAGE_DEMO_ENABLED } from "@/features/message-center/demo-types"
import { mockSession } from "@/mocks/session"
import type { DspGateway } from "@/services/dsp-gateway"

let activeSession = mockSession
let previewPassword: string | null = null

export const mockDspGateway: DspGateway = {
  async getSession() {
    return activeSession
  },
  async login() {
    activeSession = mockSession
    return activeSession
  },
  async logout() {
    if (MESSAGE_DEMO_ENABLED) {
      const response = await fetch("/api/demo/message-center/session", { method: "DELETE" })
      if (!response.ok) throw new Error("退出失败，请重试。")
    }
  },
  async switchOrganization(organizationId) {
    activeSession = {
      ...activeSession,
      currentOrganizationId: organizationId,
    }
  },
  async updatePreferences(preferences) {
    const nextPreferences = {
      ...activeSession.preferences,
      ...preferences,
    }
    mockSession.preferences = nextPreferences
    activeSession = {
      ...activeSession,
      preferences: nextPreferences,
    }
    return activeSession.preferences
  },
  async changePassword({ currentPassword, newPassword }) {
    if (previewPassword !== null && currentPassword !== previewPassword) {
      throw new Error("当前密码不正确")
    }
    previewPassword = newPassword
  },
}
