import assert from "node:assert/strict"
import test from "node:test"
import { claimAppealAccess } from "../src/features/claim-appeals/access.ts"

const billRead = "finance.bills.read"
const create = "finance.claim_appeals.create"
const billSupplement = "finance.claim_appeals.supplement"
const queryRead = "finance.claim_appeals.read"
const querySupplement = "finance.claim_appeals.query.supplement"

test("claim appeal permissions keep bill and query actions independent", () => {
  assert.deepEqual(claimAppealAccess([queryRead]), {
    canCreate: false, canBillSupplement: false, canQueryRead: true, canQuerySupplement: false,
  })
  assert.deepEqual(claimAppealAccess([billRead, create, billSupplement]), {
    canCreate: true, canBillSupplement: true, canQueryRead: false, canQuerySupplement: false,
  })
  assert.deepEqual(claimAppealAccess([queryRead, querySupplement]), {
    canCreate: false, canBillSupplement: false, canQueryRead: true, canQuerySupplement: true,
  })
  assert.deepEqual(claimAppealAccess([querySupplement, billSupplement, create]), {
    canCreate: false, canBillSupplement: false, canQueryRead: false, canQuerySupplement: false,
  })
})
