import assert from "node:assert/strict"
import test from "node:test"
import {
  defaultMetricNames, localizedMetric, localizedSnapshot, metricSnapshot, systemVariables,
} from "../src/features/message-center/system-message-translations.ts"

test("dictionary and time fields are localized without translating identity fields", () => {
  const fields = { 问题类型: "NO_ACCESS", 剩余时长: "16 小时", 运单号: "00123", 司机: "无法进入" }
  assert.deepEqual(systemVariables(fields, "zh"), { ...fields, 问题类型: "无法进入" })
  assert.deepEqual(systemVariables(fields, "es"), { ...fields, 问题类型: "Sin acceso", 剩余时长: "16 h" })
  assert.equal(systemVariables({ 问题类型: "收件人拒收" }, "en").问题类型, "Recipient refused")
  assert.equal(systemVariables({ 剩余时长: "37 分钟" }, "es").剩余时长, "37 min")
})

test("preview, saved metrics and driver details use the same labels and precision", () => {
  for (const metric of [
    { label: "最短剩余时效", value: "82 min" }, { label: "妥投量", value: 405 },
    { label: "当日领件率", value: "94.20%" }, { label: "司机断更量", value: 2 },
  ]) {
    const snapshot = metricSnapshot(metric)
    for (const language of ["zh", "en", "es"]) {
      assert.deepEqual(localizedMetric(metric, language), snapshot.translations[language])
      assert.deepEqual(localizedMetric(snapshot, language), snapshot.translations[language])
    }
    assert.notEqual(snapshot.translations.es.label, metric.label)
  }
  assert.equal(localizedMetric({ label: "当日领件率", value: "94.20%" }, "es").value, "94,20%")
})

test("legacy snapshots retain original prose and correct highlighted spans after replacement", () => {
  const body = "Caso 无法进入 / 16 小时 / Alex"
  const spans = ["无法进入", "16 小时", "Alex"].map(value => ({ start: body.indexOf(value), end: body.indexOf(value) + value.length }))
  const message = { kind: "problem-pending", system: {}, translations: { es: { title: "Prueba", body } }, variableRanges: { bodyEs: spans } }
  const result = localizedSnapshot(message)
  const text = result.translations.es.body
  assert.equal(text, "Caso Sin acceso / 16 h / Alex")
  assert.deepEqual(result.variableRanges.bodyEs.map(({ start, end }) => text.slice(start, end)), ["Sin acceso", "16 h", "Alex"])
  assert.equal(message.translations.es.body, body)
  assert.equal(localizedSnapshot(result), result)
})

test("summary and driver labels stay scoped to a single rule and publication", () => {
  const raw = { label: "无法进入", value: 0 }
  const names = defaultMetricNames([raw], [raw.label])
  const otherRule = defaultMetricNames([raw])
  names.summary.noAccess.es = "Flota"
  names.drivers.noAccess.es = "Conductor"
  const summary = metricSnapshot(raw, names.summary)
  const driver = metricSnapshot(raw, names.drivers)
  names.summary.noAccess.es = "Nueva flota"
  assert.equal(summary.code, "noAccess")
  assert.deepEqual(localizedMetric(metricSnapshot(summary), "es"), { label: "Flota", value: "0" })
  assert.deepEqual(localizedMetric(driver, "es"), { label: "Conductor", value: "0" })
  assert.equal(metricSnapshot(raw, names.summary).translations.es.label, "Nueva flota")
  assert.equal(otherRule.summary.noAccess.es, "Sin acceso")
  assert.equal(systemVariables({ 问题类型: "NO_ACCESS" }, "es").问题类型, "Sin acceso")
  assert.equal(summary.translations.zh.label, raw.label)
})

test("renaming preserves the original key, unit, precision and order", () => {
  const metrics = [{ label: "领件量", value: 123 }, { label: "当日领件率", value: "94.20%" }]
  const names = defaultMetricNames(metrics, ["POD不合规量"])
  assert.deepEqual(Object.keys(names.summary), ["pickedUp", "pickupRate"])
  assert.deepEqual(Object.keys(names.drivers), ["podInvalid"])
  names.summary.pickupRate.es = " Recogidas del día "
  assert.deepEqual(metricSnapshot(metrics[1], names.summary).translations.es,
    { label: "Recogidas del día", value: "94,20%" })
  assert.deepEqual(defaultMetricNames(), { summary: {}, drivers: {} })
  assert.throws(() => defaultMetricNames([], ["未登记字段"]), /未登记三语指标/)
})
