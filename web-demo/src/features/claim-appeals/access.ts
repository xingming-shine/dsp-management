export const CLAIM_APPEAL_PERMISSIONS = {
  create: "finance.claim_appeals.create",
  billSupplement: "finance.claim_appeals.supplement",
  queryRead: "finance.claim_appeals.read",
  querySupplement: "finance.claim_appeals.query.supplement",
} as const

export function claimAppealAccess(grants: readonly string[]) {
  const allowed = new Set(grants)
  const billRead = allowed.has("finance.bills.read")
  const queryRead = allowed.has(CLAIM_APPEAL_PERMISSIONS.queryRead)
  return {
    canCreate: billRead && allowed.has(CLAIM_APPEAL_PERMISSIONS.create),
    canBillSupplement: billRead && allowed.has(CLAIM_APPEAL_PERMISSIONS.billSupplement),
    canQueryRead: queryRead,
    canQuerySupplement: queryRead && allowed.has(CLAIM_APPEAL_PERMISSIONS.querySupplement),
  }
}
