// FMS and EPSS fixtures share one calendar anchor so their bill, waybill and
// appeal records still join when the demo is opened on a later date.
export const demoDay = new Date().toISOString().slice(0, 10)
export const demoDayAt = (dayOffset: number, hour = 0) =>
  new Date(Date.parse(`${demoDay}T00:00:00Z`) + dayOffset * 86400000 + hour * 3600000).toISOString()
export const demoBillId = `AP${demoDayAt(-3).slice(2, 10).replaceAll("-", "")}9001`
export const demoWaybill = (index: number) => `GFUS${demoBillId.slice(2, 8)}${String(index).padStart(7, "0")}`
