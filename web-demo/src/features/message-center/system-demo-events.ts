import { DEMO_DSP_ORG_ID, initialAppealState } from "@/features/claim-appeals/model"
import { pendingProblemTasks, problemSnapshotAt } from "@/features/live-dashboard/problem-task-data"
import type { DemoDriver, MessageMetric, SystemDemoKind, SystemMessageContent, SystemMessageDetails } from "./demo-types"
import { exceptionReasons } from "./system-message-catalog"

type Event = {
  businessId?: string
  id: string
  variables: Record<string, string>
  titleEn: string
  bodyEn: string
  metrics: MessageMetric[]
  webPath: string
  appAction: SystemMessageContent["appAction"]
  snapshot?: SystemMessageContent["snapshot"]
  details?: SystemMessageDetails
}

export function systemDemoEvent(kind: SystemDemoKind, organizationId: string, fleetDrivers: DemoDriver[], occurrence?: string): Event | undefined {
  const query = (params: Record<string, string>) => new URLSearchParams({ org: organizationId, ...params })
  const demoId = (key: string) => ["system", kind, organizationId, key, ...(occurrence ? [occurrence] : [])].join("-")
  switch (kind) {
    case "problem-due": {
      if (organizationId !== DEMO_DSP_ORG_ID) return
      const task = pendingProblemTasks[3]
      const now = Date.parse(problemSnapshotAt)
      const activeDeadlines = pendingProblemTasks.map(({ deadline }) => Date.parse(deadline) - now).filter((remaining) => remaining > 0)
      const remainingMinutes = Math.round((Date.parse(task.deadline) - now) / 60_000)
      const variables = { 运单号: task.waybill.id, 剩余时长: `${remainingMinutes} 分钟`, 问题类型: task.type, 司机: task.driver }
      const id = demoId(task.id)
      return {
        id, businessId: task.id, variables, titleEn: "Problem case deadline approaching",
        bodyEn: "Waybill {运单号} has less than 10 hours left to provide evidence or appeal. Case type: {问题类型}. Driver: {司机}. Please act promptly.",
        metrics: [
          { label: "待处理问题件合计", labelEn: "Open problem cases", value: pendingProblemTasks.length },
          { label: "最短剩余时效", labelEn: "Shortest time left", value: `${Math.min(...activeDeadlines) / 60_000} min` },
        ],
        webPath: `/live-dashboard?${query({ problemMessage: id })}`,
        appAction: "problem-detail",
        details: { problem: { taskId: task.id, waybill: task.waybill.id, driver: task.driver, type: task.type, typeEn: "Recipient refused", instruction: task.instruction, instructionEn: "Verify address", deadline: task.deadline } },
      }
    }
    case "claim-supplement": {
      const claim = initialAppealState.appeals.find((item) => item.dspOrgId === organizationId && item.status === "supplement_required")
      if (!claim) return
      return {
        id: demoId(claim.id), businessId: claim.id,
        variables: { 申诉工单号: claim.id }, titleEn: "Claim appeal needs more evidence",
        bodyEn: "Claim appeal {申诉工单号} needs additional documents. Please complete it in DSP Web.",
        metrics: [], webPath: `/finance/claim-appeals?${query({ appealId: claim.id })}`, appAction: "web-guide",
      }
    }
    case "delivery-exception": {
      if (!fleetDrivers.length) return
      const snapshot = { start: "2026-12-09T05:00:00Z", end: "2026-12-09T21:00:00Z", version: "v1" }
      const reasonCounts = [[2, 1, 1, 1, 0], [1, 2, 1, 2, 2]]
      const reasons = (counts: number[]) => exceptionReasons.map(([label, labelEn], index) => ({ label, labelEn, value: counts[index] }))
      const countMetric = (value: number) => ({ label: "派送异常量", labelEn: "Delivery exceptions", value })
      const rows = fleetDrivers.map((driver, index) => {
        const counts = reasonCounts[index % reasonCounts.length]
        return { id: driver.id, name: driver.name, metrics: [countMetric(counts.reduce((a, b) => a + b, 0)), ...reasons(counts)] }
      })
      const counts = exceptionReasons.map((_, index) => rows.reduce((sum, row) => sum + Number(row.metrics[index + 1].value), 0))
      const total = counts.reduce((a, b) => a + b, 0)
      const id = demoId(`${snapshot.end}-${snapshot.version}`)
      return {
        id, variables: { 异常量: String(total) }, titleEn: "Delivery exception alert",
        bodyEn: "{异常量} packages have a delivery exception today so far.",
        metrics: reasons(counts),
        webPath: `/live-dashboard?${query({ exceptionMessage: id })}`,
        appAction: "driver-drill", snapshot, details: { drivers: rows },
      }
    }
  }
}
