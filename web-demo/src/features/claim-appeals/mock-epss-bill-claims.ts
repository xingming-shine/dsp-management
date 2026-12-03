import { claimDetails, initialBillsState, type ClaimDetail } from "../bills/mock-data"
import { scenarioBillId } from "../bills/demo-claim-scenario"
import { getAppealEligibility, type Appeal, type AppealEligibility } from "./model"

export type EpssBillClaimRow = ClaimDetail & { eligibility: AppealEligibility }

// Mock of the EPSS bill-claim detail read API. The EPSS demo rows are seeded
// independently from the current FMS bill; callers receive fields and eligibility together.
export function queryMockEpssBillClaimDetails(billId: string, dspOrgId: string, appeals: Appeal[], now: string) {
  const epssSeed = initialBillsState.bills.find((item) => item.id === billId && item.kind === "delivery" && item.dspOrgId === dspOrgId)
  if (!epssSeed) return { rows: [] as EpssBillClaimRow[], total: 0 }
  const baseRows = claimDetails(epssSeed).map((row, index) => ({ ...row, type: index % 2 ? "虚假签收" : "破损" }))
  // EPSS provides two financial claim types for one waybill in this demo bill.
  const original = epssSeed.id === "AP2611250001" || epssSeed.id === scenarioBillId ? baseRows[1] : undefined
  if (original) baseRows[1] = { ...original, cents: Math.trunc(original.cents / 2) }
  const allRows = original ? [...baseRows, { ...original, type: "破损", cents: original.cents - baseRows[1].cents }] : baseRows
  const rows = allRows.map((row) => ({
    ...row,
    eligibility: getAppealEligibility(epssSeed, dspOrgId, row.id, row.type, allRows, appeals, now),
  }))
  return { rows, total: rows.length }
}

export function queryMockEpssSingleClaim(billId: string, dspOrgId: string, appeals: Appeal[], now: string, waybillNo: string, claimType: string) {
  return queryMockEpssBillClaimDetails(billId, dspOrgId, appeals, now).rows.find((row) => row.id === waybillNo && row.type === claimType)
}
