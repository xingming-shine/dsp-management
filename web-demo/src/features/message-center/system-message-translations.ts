import type { UpstreamMessageKind } from "./demo-types"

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

// Preview the sample data in the selected language without changing the scene's field keys.
const previewTranslations: Record<string, [en: string, es: string]> = {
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

export function systemPreviewText(text: string, language: "zh" | "en" | "es") {
  if (language === "zh") return text
  const hours = text.match(/^(\d+) 小时$/)
  if (hours) return hours[1] + " h"
  return previewTranslations[text]?.[language === "en" ? 0 : 1] ?? text
}
