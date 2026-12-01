import { claimDetails, initialBillsState, type ClaimDetail } from "../bills/mock-data"
import type { Bill } from "../bills/model"
import { getAppealEligibility, type Appeal, type AppealEligibility } from "./model"

export type EpssBillClaimRow = ClaimDetail & { eligibility: AppealEligibility }

// Mock of the EPSS bill-claim detail read API. The EPSS demo rows are seeded
// independently from the current FMS bill; callers receive fields and eligibility together.
export function queryMockEpssBillClaimDetails(bill: Bill | undefined, dspOrgId: string, appeals: Appeal[], now: string, waybillNo?: string) {
  if (!bill || bill.kind !== "delivery" || bill.dspOrgId !== dspOrgId) return { rows: [] as EpssBillClaimRow[], total: 0 }
  const epssSeed = initialBillsState.bills.find((item) => item.id === bill.id && item.dspOrgId === dspOrgId)
  if (!epssSeed) return { rows: [] as EpssBillClaimRow[], total: 0 }
  const allRows = claimDetails(epssSeed)
  const validWaybills = allRows.map((row) => row.id)
  const rows = allRows.filter((row) => !waybillNo || row.id === waybillNo).map((row) => ({
    ...row,
    eligibility: getAppealEligibility(bill, dspOrgId, row.id, validWaybills, appeals, now),
  }))
  return { rows, total: rows.length }
}
