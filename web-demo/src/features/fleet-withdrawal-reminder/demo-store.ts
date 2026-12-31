import type { AssessmentPeriod, ExposureRecord } from "./assessment"
import { scenarios, type ScenarioId } from "./demo-data"

const exposurePrefix = "dsp-fleet-reminder-demo:"
const scenarioPrefix = "dsp-fleet-reminder-scenario:"
const scenarioChanged = "dsp-fleet-reminder-scenario-change"
const pendingRecords = new Map<string, ExposureRecord>()
const pendingScenarios = new Map<string, ScenarioId>()
const defaultScenarios: Record<string, ScenarioId> = { "org-1": "two", "org-2": "one", "org-3": "three" }

export function defaultFleetScenario(fleetId: string): ScenarioId {
  return defaultScenarios[fleetId] ?? "normal"
}

export function readFleetScenario(fleetId: string): ScenarioId {
  const pending = pendingScenarios.get(fleetId)
  if (pending) return pending

  try {
    const saved = window.localStorage.getItem(scenarioPrefix + fleetId)
    if (saved && Object.hasOwn(scenarios, saved)) return saved as ScenarioId
  } catch {
    // The bundled sample is available even without browser storage.
  }
  return defaultFleetScenario(fleetId)
}

export function saveFleetScenario(fleetId: string, scenario: ScenarioId) {
  try {
    window.localStorage.setItem(scenarioPrefix + fleetId, scenario)
    pendingScenarios.delete(fleetId)
  } catch {
    pendingScenarios.set(fleetId, scenario)
  }
  window.dispatchEvent(new Event(scenarioChanged))
}

export function subscribeToFleetScenarios(onChange: () => void) {
  window.addEventListener(scenarioChanged, onChange)
  window.addEventListener("storage", onChange)
  return () => {
    window.removeEventListener(scenarioChanged, onChange)
    window.removeEventListener("storage", onChange)
  }
}

export function exposureKey(accountId: string, fleetId: string, id: ScenarioId) {
  const base = `${exposurePrefix}${accountId}:${fleetId}`
  return "previouslyShown" in scenarios[id] ? `${base}:${id}` : base
}

function readStoredRecord(key: string): ExposureRecord {
  const pending = pendingRecords.get(key)
  if (pending) return pending

  try {
    return JSON.parse(window.localStorage.getItem(key) ?? "null") ?? {}
  } catch {
    return {}
  }
}

export function readExposure(key: string, previouslyShown?: AssessmentPeriod): ExposureRecord {
  const record = readStoredRecord(key)
  if (!record.latestPeriod && previouslyShown) {
    return { latestPeriod: { ...previouslyShown, oneWeekShown: true } }
  }
  return record
}

export function saveExposure(key: string, record: ExposureRecord) {
  try {
    window.localStorage.setItem(key, JSON.stringify(record))
    pendingRecords.delete(key)
  } catch {
    pendingRecords.set(key, record)
  }
}
