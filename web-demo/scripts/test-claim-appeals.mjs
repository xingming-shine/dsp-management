import assert from "node:assert/strict"
import test from "node:test"
import { appealDeadline, canSupplementAppeal, createAppeal, expireSupplementRequests, getAppealEligibility, getMockEpssAppealDetail, initialAppealState, queryMockEpssAppealList, refreshMockEpssAppeals, summarizeBillAppealAvailability, summarizeBillAppealRemainingSeconds, supplementAppeal, validateAppealMaterials } from "../src/features/claim-appeals/model.ts"

const bill = { id: "AP2611250001", kind: "delivery", dspOrgId: "org-1", createdAt: "2026-11-25T16:00:00Z", status: "confirmed", fleet: "BNA-PNS", logs: [{ action: "DSP确认账单", time: "2026-11-25T18:00:00Z" }] }
const waybill = "GFUS2611250000001"
const proof = [{ name: "proof.jpg", size: 1000, type: "image/jpeg", previewUrl: "blob:appeal-preview" }]
const now = "2026-11-26T12:00:00Z"

test("EPSS eligibility respects DSP, confirmation, waybill membership and the exact 168-hour cutoff", () => {
  assert.equal(appealDeadline(bill.createdAt), "2026-12-02T16:00:00.000Z")
  assert.equal(getAppealEligibility(bill, "org-1", waybill, [waybill], [], now).canAppeal, true)
  assert.equal(getAppealEligibility(bill, "org-1", waybill, [waybill], [], now).remainingSeconds, 532800)
  assert.equal(getAppealEligibility({ ...bill, id: "LP2611250001", kind: "claim" }, "org-1", waybill, [waybill], [], now).reasonCode, "BILL_NOT_FOUND")
  assert.equal(getAppealEligibility(bill, "org-2", waybill, [waybill], [], now).reasonCode, "DSP_MISMATCH")
  assert.equal(getAppealEligibility({ ...bill, status: "pending" }, "org-1", waybill, [waybill], [], now).reasonCode, "BILL_NOT_CONFIRMED")
  assert.equal(getAppealEligibility(bill, "org-1", "MISSING", [waybill], [], now).reasonCode, "WAYBILL_NOT_FOUND")
  assert.equal(getAppealEligibility(bill, "org-1", waybill, [waybill], [], "2026-12-02T15:59:59.999Z").canAppeal, true)
  assert.equal(getAppealEligibility(bill, "org-1", waybill, [waybill], [], "2026-12-02T15:59:59.999Z").remainingSeconds, 1)
  assert.equal(getAppealEligibility(bill, "org-1", waybill, [waybill], [], "2026-12-02T16:00:00.000Z").reasonCode, "BILL_EXPIRED")
  assert.equal(getAppealEligibility(bill, "org-1", waybill, [waybill], [], "2026-12-02T16:00:00.000Z").remainingSeconds, 0)
})

test("one appeal is allowed per bill, DSP and waybill; another bill has a separate chance", () => {
  const { state, appeal } = createAppeal({ appeals: [] }, bill, "org-1", waybill, [waybill], "破损件", -29334, "Edgar Chiquito", "20406", "申请复核", proof, "John Smith", now)
  assert.equal(appeal.status, "pending")
  assert.equal(appeal.billConfirmedAt, "2026-11-25T18:00:00Z")
  assert.equal(appeal.courierId, "20406")
  assert.equal(appeal.claimType, "破损")
  assert.equal(appeal.events[0].materials[0].name, "proof.jpg")
  assert.equal(appeal.events[0].materials[0].previewUrl, "blob:appeal-preview")
  assert.equal(getAppealEligibility(bill, "org-1", waybill, [waybill], state.appeals, now).reasonCode, "ALREADY_APPEALED")
  assert.throws(() => createAppeal(state, bill, "org-1", waybill, [waybill], "破损件", -29334, "Edgar Chiquito", "20406", "再次申诉", proof, "John Smith", now), /已存在理赔申诉单/)
  assert.equal(getAppealEligibility({ ...bill, id: "AP2611260002" }, "org-1", waybill, [waybill], state.appeals, now).canAppeal, true)
})

test("bill list is appealable when any waybill is eligible and shows unknown for incomplete results", () => {
  const secondWaybill = "GFUS2611250000006"
  const waybills = [waybill, secondWaybill]
  const results = new Map(waybills.map((number) => [number, getAppealEligibility(bill, "org-1", number, waybills, [], now)]))
  assert.equal(summarizeBillAppealAvailability(waybills, results), "eligible")
  assert.equal(summarizeBillAppealRemainingSeconds(waybills, results), 532800)
  assert.equal(summarizeBillAppealAvailability([secondWaybill], results), "ineligible")
  assert.equal(summarizeBillAppealRemainingSeconds([secondWaybill], results), undefined)
  assert.equal(summarizeBillAppealAvailability(waybills, new Map([[waybill, results.get(waybill)]])), "unavailable")
  assert.equal(summarizeBillAppealRemainingSeconds(waybills, new Map([[waybill, results.get(waybill)]])), undefined)
  assert.equal(summarizeBillAppealRemainingSeconds([waybill, "THIRD"], new Map([[waybill, { canAppeal: true, deadlineAt: "2026-11-28T12:00:00Z", remainingSeconds: 7200 }], ["THIRD", { canAppeal: true, deadlineAt: "2026-11-28T11:00:00Z", remainingSeconds: 3600 }]])), 3600)
  assert.equal(summarizeBillAppealAvailability(waybills, null), "unavailable")
})

test("material limits and supplement deadline keep the original appeal", () => {
  assert.throws(() => validateAppealMaterials([]), /1–5/)
  assert.throws(() => validateAppealMaterials(Array(6).fill(proof[0])), /1–5/)
  assert.throws(() => validateAppealMaterials([{ name: "bad.exe", size: 1000 }]), /支持/)
  const { appeal } = createAppeal({ appeals: [] }, bill, "org-1", waybill, [waybill], "破损件", -29334, "Edgar Chiquito", "20406", "申请复核", proof, "John Smith", now)
  const requested = { ...appeal, status: "supplement_required", supplementDueAt: "2026-11-28T12:00:00Z", supplementDescription: "补交交接照片" }
  const beforeDeadline = refreshMockEpssAppeals({ appeals: [requested] }, "2026-11-28T11:59:59Z").appeals[0]
  assert.equal(beforeDeadline.supplementRemainingSeconds, 1)
  assert.equal(canSupplementAppeal(beforeDeadline), true)
  const atDeadline = refreshMockEpssAppeals({ appeals: [requested] }, "2026-11-28T12:00:00Z").appeals[0]
  assert.equal(atDeadline.status, "rejected")
  assert.equal(canSupplementAppeal(atDeadline), false)
  assert.equal(canSupplementAppeal({ ...beforeDeadline, supplementedAt: "2026-11-28T11:00:00Z" }), false)
  const state = { appeals: [requested] }
  const supplemented = supplementAppeal(state, appeal.id, "org-1", "补交照片", proof, "John Smith", "2026-11-28T11:59:59Z")
  assert.equal(supplemented.appeals.length, 1)
  assert.equal(supplemented.appeals[0].id, appeal.id)
  assert.equal(supplemented.appeals[0].status, "reviewing")
  const filters = { from: "", to: "", waybillNo: "", billId: "", claimType: "all", status: "all", reversalStatus: "all" }
  assert.equal(queryMockEpssAppealList(supplemented, "org-1", filters, "America/New_York").quickCounts.reviewing, 1)
  assert.equal(queryMockEpssAppealList(supplemented, "org-1", filters, "America/New_York").quickCounts.pending, 0)
  assert.deepEqual(queryMockEpssAppealList(supplemented, "org-1", { ...filters, status: "reviewing" }, "America/New_York").rows.map((row) => row.id), [appeal.id])
  assert.equal(supplemented.appeals[0].reason, "补交照片")
  assert.equal(supplemented.appeals[0].materials[0].name, "proof.jpg")
  assert.equal(supplemented.appeals[0].events[0].title, "已补充材料")
  assert.equal(supplemented.appeals[0].events[0].materials[0].name, "proof.jpg")
  assert.equal(supplemented.appeals[0].events[1].materials[0].name, "proof.jpg")
  assert.throws(() => supplementAppeal(state, appeal.id, "org-1", "补交照片", proof, "John Smith", "2026-11-28T12:00:00Z"), /超过 48 小时/)
  assert.throws(() => supplementAppeal(supplemented, appeal.id, "org-1", "再次补交", proof, "John Smith", "2026-11-28T11:59:59Z"), /不可补充材料/)
  const expired = expireSupplementRequests(state, "2026-11-28T12:00:00Z")
  assert.equal(expired.appeals[0].status, "rejected")
  assert.equal(expired.appeals[0].resultReasonType, "超时未补件")
  assert.equal(expireSupplementRequests(expired, "2026-11-29T00:00:00Z"), expired)
})

test("EPSS mock list and detail keep DSP scope and return full detail fields", () => {
  const { state, appeal } = createAppeal({ appeals: [] }, bill, "org-1", waybill, [waybill], "破损件", -29334, "Edgar Chiquito", "20406", "申请复核", proof, "John Smith", now)
  const filters = { from: "", to: "", waybillNo: "", billId: "", claimType: "all", status: "all", reversalStatus: "all" }
  const list = queryMockEpssAppealList(state, "org-1", filters, "America/New_York")
  assert.equal(list.total, 1)
  assert.ok(list.claimTypes.includes("司机偷盗"))
  assert.ok(list.claimTypes.includes("虚假签收"))
  assert.equal(new Set(list.claimTypes).size, list.claimTypes.length)
  assert.deepEqual(queryMockEpssAppealList({ appeals: [] }, "org-1", filters, "America/New_York").claimTypes, list.claimTypes)
  assert.equal(list.quickCounts.pending, 1)
  assert.equal(list.quickCounts.reviewing, 0)
  assert.equal(list.quickCounts.pending_reversal, 0)
  assert.equal(getMockEpssAppealDetail(state, "org-1", appeal.id)?.courierId, "20406")
  assert.equal(getMockEpssAppealDetail(state, "org-2", appeal.id), undefined)
})

test("seeded appeals include one successful and one failed review after a single supplement", () => {
  const supplemented = initialAppealState.appeals.filter((appeal) => appeal.supplementedAt)
  assert.equal(supplemented.length, 2)
  assert.deepEqual(supplemented.map((appeal) => appeal.status).sort(), ["approved", "rejected"])
  for (const appeal of supplemented) {
    assert.equal(appeal.events.filter((event) => event.title === "已补充材料").length, 1)
    assert.equal(appeal.events.filter((event) => event.title === "请补充材料").length, 1)
    assert.equal(appeal.events.length, 4)
    assert.equal(appeal.materials[0].id, appeal.supplementMaterials[0].id)
  }
})

test("seeded supplement requests cover filled and omitted optional quality-control fields", () => {
  const pendingSupplements = initialAppealState.appeals.filter((appeal) => appeal.status === "supplement_required")
  assert.equal(pendingSupplements.length, 2)
  const filled = pendingSupplements.find((appeal) => appeal.id === "AP20261126002")
  const omitted = pendingSupplements.find((appeal) => appeal.id === "AP20261129001")
  assert.ok(filled?.supplementDescription)
  assert.ok(filled?.supplementDescriptionAttachments?.length)
  assert.ok(omitted?.supplementReason)
  assert.equal(omitted.supplementDescription, undefined)
  assert.equal(omitted.supplementDescriptionAttachments, undefined)
  assert.equal(omitted.events[0].note, undefined)
  assert.equal(omitted.events[0].materials, undefined)
  const filters = { from: "", to: "", waybillNo: "", billId: "", claimType: "all", status: "all", reversalStatus: "all" }
  const list = queryMockEpssAppealList(initialAppealState, "org-1", filters, "America/New_York")
  assert.equal(list.total, 8)
  assert.equal(list.quickCounts.supplement_required, 2)
})

test("EPSS reversal status is independent from appeal approval and supports DSP-scoped filtering", () => {
  const base = { from: "", to: "", waybillNo: "", billId: "", claimType: "all", status: "all", reversalStatus: "all" }
  const state = { appeals: [
    { id: "A1", dspOrgId: "org-1", submittedAt: now, status: "approved", reversalStatus: "pending_reversal", billId: bill.id, waybillNo: waybill, claimType: "破损件" },
    { id: "A2", dspOrgId: "org-1", submittedAt: now, status: "approved", reversalStatus: "reversed", reversalBillId: "RC1", billId: bill.id, waybillNo: waybill, claimType: "破损件" },
    { id: "A3", dspOrgId: "org-1", submittedAt: now, status: "approved", billId: bill.id, waybillNo: waybill, claimType: "破损件" },
    { id: "A4", dspOrgId: "org-2", submittedAt: now, status: "approved", reversalStatus: "pending_reversal", billId: bill.id, waybillNo: waybill, claimType: "破损件" },
    { id: "A5", dspOrgId: "org-1", submittedAt: now, status: "pending", reversalStatus: "pending_reversal", billId: bill.id, waybillNo: waybill, claimType: "破损件" },
  ] }
  const all = queryMockEpssAppealList(state, "org-1", base, "America/New_York")
  assert.equal(all.total, 4)
  assert.equal(all.quickCounts.pending_reversal, 2)
  assert.deepEqual(queryMockEpssAppealList(state, "org-1", { ...base, reversalStatus: "pending_reversal" }, "America/New_York").rows.map((row) => row.id), ["A1", "A5"])
  assert.deepEqual(queryMockEpssAppealList(state, "org-1", { ...base, reversalStatus: "reversed" }, "America/New_York").rows.map((row) => row.id), ["A2"])
  assert.equal(getMockEpssAppealDetail(state, "org-1", "A2")?.reversalBillId, "RC1")
})
