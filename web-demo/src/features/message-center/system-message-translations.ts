import type { AnnouncementLocale, DemoMessage, MessageMetric, MetricLabels, MetricNames, SystemCopyField, UpstreamMessageKind } from "./demo-types"

export const systemMessageTranslations = {
  "pickup-task": {
    en: ["New fleet pickup task", "The station assigned a new pickup task. Please allocate it promptly."],
    es: ["Nueva tarea de recogida para la flota", "La estación asignó una nueva tarea de recogida. Distribúyela lo antes posible."],
  },
  "problem-pending": {
    en: ["New problem case needs evidence or an appeal", "Waybill {运单号} needs evidence or an appeal. Time remaining: {剩余时长}. Case type: {问题类型}. Driver: {司机}. Please act promptly."],
    es: ["Nueva incidencia pendiente de pruebas o apelación", "El envío {运单号} requiere pruebas o una apelación. Tiempo restante: {剩余时长}. Tipo de incidencia: {问题类型}. Conductor: {司机}. Atiéndela lo antes posible."],
  },
  "problem-due": {
    en: ["Problem case deadline approaching", "Waybill {运单号} has less than 10 hours left to provide evidence or appeal. Case type: {问题类型}. Driver: {司机}. Please act promptly."],
    es: ["El plazo de una incidencia está por vencer", "Quedan menos de 10 horas para aportar pruebas o apelar el envío {运单号}. Tipo de incidencia: {问题类型}. Conductor: {司机}. Atiéndela lo antes posible."],
  },
  "claim-supplement": {
    en: ["Claim appeal needs additional documents", "Claim appeal {申诉工单号} requires additional documents. Please submit them promptly."],
    es: ["La apelación del reclamo requiere más documentos", "La apelación {申诉工单号} requiere documentos adicionales. Envíalos lo antes posible."],
  },
  "claim-due": {
    en: ["Claim appeal deadline approaching", "Less than 10 hours remain to submit additional documents for claim appeal {申诉工单号}. Please act promptly."],
    es: ["El plazo de la apelación está por vencer", "Quedan menos de 10 horas para aportar los documentos de la apelación {申诉工单号}. Atiéndela lo antes posible."],
  },
  "driver-registration": {
    en: ["Driver registration application", "{司机} submitted a new driver registration application. Please review it promptly."],
    es: ["Solicitud de registro de conductor", "{司机} envió una nueva solicitud de registro como conductor. Revísala lo antes posible."],
  },
  "driver-update": {
    en: ["Driver profile update request", "{司机} submitted updated driver information. Please review it promptly."],
    es: ["Solicitud de actualización de datos del conductor", "{司机} envió datos actualizados. Revisa la solicitud lo antes posible."],
  },
  "withdrawal-enable": {
    en: ["Request to enable driver withdrawals", "{司机} requested to enable withdrawal mode. Please review the request promptly."],
    es: ["Solicitud para activar los retiros del conductor", "{司机} solicitó activar el modo de retiro. Revisa la solicitud lo antes posible."],
  },
  "withdrawal-disable": {
    en: ["Request to disable driver withdrawals", "{司机} requested to disable withdrawal mode. Please review the request promptly."],
    es: ["Solicitud para desactivar los retiros del conductor", "{司机} solicitó desactivar el modo de retiro. Revisa la solicitud lo antes posible."],
  },
  "pod-alert": {
    en: ["Non-compliant proof of delivery", "{异常量} packages delivered in the last 24 hours have non-compliant proof of delivery. Please review them."],
    es: ["Comprobantes de entrega no conformes", "Hay {异常量} paquetes entregados en las últimas 24 horas con comprobantes no conformes. Revísalos."],
  },
  "delivery-exception": {
    en: ["Delivery exception alert", "{异常量} packages have had a delivery exception so far today."],
    es: ["Alerta de incidencias de entrega", "Hasta el momento, hoy se registraron incidencias de entrega en {异常量} paquetes."],
  },
  "daily-report": {
    en: ["Daily fleet operations report", "Yesterday’s fleet report ({统计周期}) is available. Updated: {更新时间}."],
    es: ["Informe diario de operaciones de la flota", "El informe de la flota de ayer ({统计周期}) ya está disponible. Actualización: {更新时间}."],
  },
  "weekly-report": {
    en: ["Weekly fleet operations report", "The fleet report for {统计周期} is available. Updated: {更新时间}."],
    es: ["Informe semanal de operaciones de la flota", "El informe de la flota de {统计周期} ya está disponible. Actualización: {更新时间}."],
  },
  "monthly-report": {
    en: ["Monthly fleet operations report", "The fleet report for {统计周期} is available. Updated: {更新时间}."],
    es: ["Informe mensual de operaciones de la flota", "El informe de la flota de {统计周期} ya está disponible. Actualización: {更新时间}."],
  },
  "monthly-drivers": {
    en: ["Monthly driver performance report", "Driver performance for {统计周期} is available. Updated: {更新时间}."],
    es: ["Informe mensual de rendimiento de conductores", "Los datos de rendimiento de {统计周期} ya están disponibles. Actualización: {更新时间}."],
  },
} satisfies Record<UpstreamMessageKind, { en: [string, string]; es: [string, string] }>

// The demo catalog uses the original field names as stable keys.
const dictionary: Record<string, [en: string, es: string]> = {
  疑似丢失: ["Suspected loss", "Posible pérdida"],
  疑似虚假签收: ["Suspected false delivery", "Posible entrega falsa"],
  POD不合规量: ["Non-compliant PODs", "Comprobantes no conformes"],
  派送异常量: ["Delivery exceptions", "Incidencias de entrega"],
  星级: ["Rating", "Valoración"],
  得分: ["Score", "Puntuación"],
  红线行为量: ["Serious violations", "Infracciones graves"],
  司机客诉量: ["Customer complaints", "Quejas de clientes"],
  司机断更量: ["Tracking gaps", "Envíos sin actualizar"],
  应领件量: ["Expected pickups", "Recogidas previstas"],
  派送日期: ["Delivery date", "Fecha de entrega"],
  路区: ["Route", "Ruta"],
  待处理问题件合计: ["Open problem cases", "Incidencias pendientes"],
  最短剩余时效: ["Shortest time left", "Menor tiempo restante"],
  待审核司机合计: ["Drivers pending review", "Conductores pendientes de revisión"],
  收件人拒收: ["Recipient refused", "Rechazado por el destinatario"],
  无法投递: ["Unable to deliver", "Entrega imposible"],
  "地址错误/不详": ["Invalid or incomplete address", "Dirección incorrecta o incompleta"],
  无法进入: ["No access", "Sin acceso"],
  商业地址关门: ["Business closed", "Negocio cerrado"],
  领件量: ["Packages picked up", "Paquetes recogidos"],
  妥投量: ["Packages delivered", "Paquetes entregados"],
  当日领件率: ["Same-day pickup rate", "Tasa de recogida en el día"],
  "2400妥投率": ["24h delivery rate", "Tasa de entrega en 24 h"],
  "4800妥投率": ["48h delivery rate", "Tasa de entrega en 48 h"],
  "72H完结率": ["72h completion rate", "Tasa de finalización en 72 h"],
  DSP断更率: ["DSP tracking gap rate", "Tasa de envíos sin actualizar del DSP"],
  虚假签收率: ["False delivery rate", "Tasa de entregas falsas"],
  DSP疑似丢失数: ["Suspected DSP losses", "Posibles pérdidas del DSP"],
  总分: ["Total score", "Puntuación total"],
  站点内排名: ["Station rank", "Posición en la estación"],
  有效客诉率: ["Valid complaint rate", "Tasa de quejas válidas"],
  高分司机占比: ["Top-rated driver share", "Proporción de conductores destacados"],
  "3/4/5星司机出勤率": ["3–5 star driver attendance", "Asistencia de conductores de 3 a 5 estrellas"],
  派件司机人数: ["Delivery drivers", "Repartidores"],
  活跃司机人数: ["Active drivers", "Conductores activos"],
  派件司机平均星级: ["Average driver rating", "Valoración media"],
  派件司机平均分数: ["Average driver score", "Puntuación media"],
}

function translatedLabel(text: string, language: AnnouncementLocale) {
  if (language === "zh") return text
  return dictionary[text]?.[language === "en" ? 0 : 1] ?? text
}

function duration(text: string, language: AnnouncementLocale) {
  return text.replace(/([0-9.]+) *(小时|分钟|min|h)/g, (_, amount, unit) => {
    const hours = unit === "小时" || unit === "h"
    return amount + " " + (language === "zh" ? (hours ? "小时" : "分钟") : (hours ? "h" : "min"))
  })
}

const numbers = {
  zh: new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 10 }),
  en: new Intl.NumberFormat("en-US", { maximumFractionDigits: 10 }),
  es: new Intl.NumberFormat("es-ES", { maximumFractionDigits: 10 }),
}

export function systemVariables(fields: Record<string, string>, language: AnnouncementLocale) {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => {
    // Never translate arbitrary text such as a name, route or waybill number.
    switch (key) {
      case "问题类型": return [key, translatedLabel(value === "NO_ACCESS" ? "无法进入" : value, language)]
      case "剩余时长": return [key, duration(value, language)]
      case "异常量": return [key, /^\d+$/.test(value) ? numbers[language].format(Number(value)) : value]
      case "统计周期": return [key, language === "zh" ? value : value.replace("（", " (").replace("）", ")")]
      default: return [key, value]
    }
  }))
}

export function localizedMetric(metric: MessageMetric, language: AnnouncementLocale) {
  const saved = metric.translations?.[language]
  if (saved) return saved
  const label = language === "en" && metric.labelEn ? metric.labelEn : translatedLabel(metric.label, language)
  let value = metric.value
  if (metric.label === "最短剩余时效") value = duration(String(value), language)
  else if (typeof value === "number") value = numbers[language].format(value)
  else if (/^\d+(\.\d+)?%$/.test(value)) {
    const [integer, decimal] = value.slice(0, -1).split(".")
    value = integer + (decimal ? (language === "es" ? "," : ".") + decimal : "") + "%"
  }
  return { label, value }
}

// The existing demo events identify metrics by their original Chinese keys.
// Only these registered API keys can be used for display-name overrides.
const metricCodes: Record<string, string> = {
  应领件量: "pickupCount", 派送日期: "deliveryDate", 路区: "routeCode",
  待处理问题件合计: "pendingCases", 最短剩余时效: "earliestDeadlineAt", 待审核司机合计: "pendingDrivers",
  POD不合规量: "podInvalid", 派送异常量: "exceptionCount", 收件人拒收: "refused",
  无法投递: "undeliverable", "地址错误/不详": "badAddress", 无法进入: "noAccess", 商业地址关门: "businessClosed",
  领件量: "pickedUp", 妥投量: "delivered", 当日领件率: "pickupRate",
  "2400妥投率": "delivery2400Rate", "4800妥投率": "delivery4800Rate", "72H完结率": "closed72hRate",
  DSP断更率: "trackingGapRate", 虚假签收率: "falseDeliveryRate", DSP疑似丢失数: "suspectedLost",
  总分: "score", 站点内排名: "rank", 有效客诉率: "validComplaintRate",
  高分司机占比: "highScoreDriverRate", "3/4/5星司机出勤率": "attendance345Rate",
  派件司机人数: "dispatchDrivers", 活跃司机人数: "activeDrivers", 派件司机平均星级: "meanStars",
  派件司机平均分数: "meanScore", 星级: "stars", 得分: "score", 红线行为量: "redLineCount",
  司机客诉量: "complaints", 司机断更量: "trackingGaps",
}

export function defaultMetricNames(metrics: MessageMetric[] = [], driverFields: string[] = []): MetricNames {
  function group(labels: string[]) {
    return Object.fromEntries(labels.map(zh => {
      const code = metricCodes[zh]
      if (!code || !dictionary[zh]) throw new Error(`未登记三语指标：${zh}`)
      const [en, es] = dictionary[zh]
      return [code, { zh, en, es }]
    }))
  }
  return { summary: group(metrics.map(metric => metric.label)), drivers: group(driverFields) }
}

export function metricSnapshot(metric: MessageMetric, names?: Record<string, MetricLabels>): MessageMetric {
  if (metric.translations && !names) return metric
  const code = metric.code ?? metricCodes[metric.label]
  const labels = names?.[code]
  const localized = (language: AnnouncementLocale) => {
    const original = localizedMetric(metric, language)
    return labels ? { ...original, label: labels[language].trim() || "—" } : original
  }
  return { ...metric, code, translations: {
    zh: localized("zh"), en: localized("en"), es: localized("es"),
  } }
}

// Older demo snapshots put the Chinese variable values in every translation.
// Repair only marked spans. Never apply today's templates to previously sent copy.
export function localizedSnapshot(message: DemoMessage): DemoMessage {
  if (!message.system || message.localizedVariables || !message.translations || !message.variableRanges) return message
  const translations = { ...message.translations }
  const ranges = { ...message.variableRanges }
  for (const language of ["en", "es"] as const) {
    const copy = translations[language]
    if (!copy) continue
    const updated = { ...copy }
    for (const part of ["title", "body"] as const) {
      const key: SystemCopyField = `${part}${language === "en" ? "En" : "Es"}`
      const spans = ranges[key]
      if (!spans?.length) continue
      const original = copy[part]
      let result = ""
      let cursor = 0
      ranges[key] = spans.map(({ start, end }) => {
        result += original.slice(cursor, start)
        const raw = original.slice(start, end)
        const offset = result.length
        if (/^\d+ (小时|分钟)$/.test(raw)) result += duration(raw, language)
        else if (message.kind.startsWith("problem-") && Object.hasOwn(dictionary, raw)) result += translatedLabel(raw, language)
        else if (message.kind === "weekly-report" && /^W\d+（/.test(raw)) result += systemVariables({ 统计周期: raw }, language).统计周期
        else result += raw
        cursor = end
        return { start: offset, end: result.length }
      })
      updated[part] = result + original.slice(cursor)
    }
    translations[language] = updated
  }
  return { ...message, localizedVariables: true, translations, variableRanges: ranges }
}

// Decode the authorized query using the frozen driver labels, never card labels.
export function driverDisplayMetrics(values: import("./message-scene").SceneValue[], names: Record<string, MetricLabels> = {}) {
  return values.map(({code,value}) => metricSnapshot({
    code, label: names[code]?.zh ?? code,
    value: typeof value === "boolean" ? String(value) : typeof value === "number" && code.endsWith("Rate") ? value + "%" : value,
  }, names))
}
