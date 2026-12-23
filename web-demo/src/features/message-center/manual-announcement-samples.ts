import { summarizeAnnouncement } from "./announcement-content"
import { announcementLocales, type AnnouncementAudience, type AnnouncementContent, type AnnouncementNode, type AnnouncementTranslations } from "./demo-types"

type Copy = readonly [title: string, body: string]
type LocalizedCopy = readonly [zh: Copy, en?: Copy, es?: Copy]
type SampleImage = "parcels" | "siren" | "unavailable"
type SampleAttachment = { image: SampleImage; afterParagraph?: number }

interface ManualSample {
  id: string
  hoursAgo: number
  status: "draft" | "published" | "withdrawn"
  delayPhoneReminder?: boolean
  audience: AnnouncementAudience
  copy: LocalizedCopy
  previous?: LocalizedCopy[]
  attachments?: SampleAttachment[]
  read?: boolean
}

const manager = ["role-manager"]
const leadership = ["role-manager", "role-owner"]
const allManagers: AnnouncementAudience = { targetScope: "all", roleIds: manager }
const allLeadership: AnnouncementAudience = { targetScope: "all", roleIds: leadership }
const newYork: AnnouncementAudience = { targetScope: "selected", organizationIds: ["org-1", "org-2"], roleIds: manager }

export const manualAnnouncementSamples: ManualSample[] = [
  {
    id: "packing-kit-pickup", hoursAgo: 0, status: "published", audience: allManagers, attachments: [{ image: "parcels" }],
    copy: [
      ["节前包装物料领取通知", "各车队可在周五 16:00 前到站点物料区领取纸箱、封箱胶带和面单袋。\n请由车队负责人统一领取，并按当天实际需求登记数量。"],
      ["Holiday packaging supplies pickup", "Fleets can collect cartons, packing tape, and label pouches from the station supply area by 16:00 on Friday.\nPlease have one fleet lead collect the supplies and record the quantities needed for that day."],
      ["Recogida de material de embalaje antes del festivo", "Las flotas pueden recoger cajas, cinta de embalaje y fundas para etiquetas en la zona de suministros hasta el viernes a las 16:00.\nUna persona responsable de cada flota debe recoger el material y registrar las cantidades necesarias para ese día."],
    ],
  },
  {
    id: "weekend-handoff", hoursAgo: 3, status: "published", audience: allManagers,
    copy: [
      ["周末交接时间调整", "周六末班交接改到 18:30。请在 18:15 前完成异常件清点，并同步给值班同事。"],
      ["Weekend handoff time changed", "Saturday’s last handoff moves to 18:30. Count exception parcels by 18:15 and brief the staff on duty."],
      ["Cambio de horario en la entrega del fin de semana", "La última entrega del sábado pasa a las 18:30. Cuenta los paquetes con incidencias antes de las 18:15 e informa al personal de turno."],
    ],
    previous: [[
      ["周末交接时间安排", "周六末班交接安排在 18:00，请提前清点异常件。"],
      ["Weekend handoff schedule", "Saturday’s last handoff is at 18:00. Count exception parcels in advance."],
      ["Horario de entrega del fin de semana", "La última entrega del sábado es a las 18:00. Cuenta los paquetes con incidencias con antelación."],
    ]],
  },
  {
    id: "overnight-count", hoursAgo: 1, status: "published", delayPhoneReminder: true, audience: newYork,
    copy: [
      ["夜间盘点值班安排", "请值班负责人确认未出库件数量，次日上班后提交盘点结果。"],
      ["Overnight inventory duty", "The lead on duty should count parcels still in the station and submit the result next shift."],
      ["Turno de inventario nocturno", "La persona responsable debe contar los paquetes que siguen en la estación y enviar el resultado al comenzar el siguiente turno."],
    ],
  },
  {
    id: "packing-supplies", hoursAgo: 5, status: "published", audience: newYork, attachments: [{ image: "parcels" }],
    copy: [
      ["包装耗材集中回收", "周五收班前，请将可复用纸箱集中放到站点回收区。"],
      ["Packaging supply collection", "Bring reusable cartons to the station’s collection area before the end of Friday’s shift."],
      ["Recogida de material de embalaje", "Lleva las cajas reutilizables a la zona de recogida antes de terminar el turno del viernes."],
    ],
  },
  {
    id: "peak-reminder", hoursAgo: 7, status: "published", audience: allLeadership, attachments: [{ image: "siren" }],
    copy: [
      ["高峰作业提醒图", ""],
      ["Peak operations reminder poster", ""],
      ["Cartel de aviso para operaciones en hora punta", ""],
    ],
  },
  {
    id: "station-handoff-guide", hoursAgo: 12 * 24, status: "published", audience: allManagers,
    copy: [
      ["节日期间车队交接与站点异常件处理安排", "节日期间请各车队按新的站点交接流程作业。值班负责人需要提前核对司机排班，并确认每个路区都安排了交接人员。\n\n第一步：收班前将未派送和退回包裹分区摆放，逐件核对面单与扫描记录。\n第二步：在当班工单内登记异常原因、预计处理时间和下一班联系人。\n第三步：完成清点后，由交接双方核对件数并确认。次日值班同事可按登记记录继续处理。"],
      ["Holiday fleet handoff and station parcel exception instructions", "During the holiday, follow the updated station handoff process. The shift lead should confirm the driver schedule and assign someone to cover each zone.\n\nFirst, separate undelivered and returned parcels before closing and verify the label against each scan.\nSecond, list the exception reason, estimated resolution time and incoming contact in the shift ticket.\nFinally, both shift leads confirm the count. The next shift can then resume work from the ticket."],
      ["Instrucciones para el traspaso de la flota y las incidencias de paquetes durante el festivo", "Durante el festivo, sigue el proceso actualizado de traspaso. La persona responsable debe confirmar los turnos y asignar una persona a cada zona.\n\nPrimero, separa los paquetes pendientes y devueltos, y comprueba sus etiquetas.\nDespués, registra el motivo, el plazo previsto y el contacto del turno entrante.\nAl terminar, ambas personas responsables confirman el recuento para que el siguiente turno pueda continuar."],
    ],
  },
  {
    id: "station-safety-posters", hoursAgo: 45 * 24, status: "published", audience: allManagers,
    attachments: [{ image: "siren" }, { image: "parcels" }],
    copy: [
      ["站点作业提醒图集", ""],
      ["Station operations posters", ""],
      ["Carteles de operaciones de la estación", ""],
    ],
  },
  {
    id: "loading-zone-guide", hoursAgo: 0.75, status: "published", audience: allManagers,
    attachments: [{ image: "parcels", afterParagraph: 1 }, { image: "siren", afterParagraph: 3 }],
    copy: [
      ["装车区调整说明与现场示意", "周一起，上午第一班车队从 2 号门进入装车区。到场后请按值班人员指引停靠，先确认路区和待装件数，再领取当班面单。\n第一张图用于核对物料领取。司机需确认纸箱、面单袋和封箱胶带已按任务量备齐。\n第二张图用于核对安全提醒。车辆离场前请检查车门、行车记录仪和通道是否畅通。\n遇到临时封闭或车辆故障时，由车队负责人联系站点调度协调替代停靠区。"],
      ["Loading zone changes and visual guide", "From Monday, the first morning fleet enters through gate 2. Follow the marshal, verify your zone and parcel count, then collect your labels.\nUse the first illustration to check packaging supplies. Drivers should confirm that cartons, pouches and tape are ready.\nUse the second illustration for the safety check before leaving the loading zone.\nIf a bay is closed or a vehicle breaks down, have the fleet lead contact station dispatch for a replacement bay."],
      ["Cambios en la zona de carga y guía visual", "Desde el lunes, la primera flota de la mañana entra por la puerta 2. Sigue las indicaciones, confirma tu zona y revisa el número de paquetes antes de recoger las etiquetas.\nUsa la primera ilustración para verificar los materiales de embalaje.\nUsa la segunda ilustración para la comprobación de seguridad antes de salir.\nSi se cierra un muelle o falla un vehículo, avisa al equipo de despacho de la estación."],
    ],
  },
  {
    id: "station-map-attachment", hoursAgo: 1.25, status: "published", audience: allManagers,
    attachments: [{ image: "unavailable" }, { image: "siren" }],
    copy: [
      ["站点入口示意与安全提醒", "请在出车前查看站点入口示意和安全提醒。"],
      ["Station entrance and safety reminder", "Review the station entrance map and safety reminder before departure."],
      ["Acceso a la estación y aviso de seguridad", "Consulta el mapa de acceso y el aviso de seguridad antes de salir."],
    ],
  },
  {
    id: "photo-check", hoursAgo: 9, status: "published", audience: { targetScope: "selected", organizationIds: ["org-1"], roleIds: manager }, read: true,
    copy: [
      ["签收照片检查要点", "请抽查当天上传的签收照片。\n确认包裹和投放位置都清晰可见，模糊照片及时补正。"],
      ["Proof-of-delivery photo checks", "Spot-check today’s delivery photos.\nMake sure the parcel and its drop-off location are clear, and correct blurry photos promptly."],
      ["Revisión de fotos de entrega", "Revisa una muestra de las fotos de entrega de hoy.\nComprueba que se vean el paquete y el lugar de entrega, y corrige las fotos borrosas."],
    ],
  },
  {
    id: "reconciliation", hoursAgo: 11, status: "draft", audience: { targetScope: "all", roleIds: ["role-finance"] },
    copy: [
      ["对账资料提交提醒", "请先核对账期与异常明细，再提交本周对账资料。"],
      ["Reconciliation documents reminder", "Verify the billing period and exceptions before sending this week’s reconciliation documents."],
      ["Recordatorio de documentos de conciliación", "Verifica el periodo de facturación y las incidencias antes de enviar los documentos de esta semana."],
    ],
  },
  {
    id: "driver-training", hoursAgo: 120 * 24, status: "published", audience: { targetScope: "selected", organizationIds: ["org-1", "org-3"], roleIds: leadership },
    copy: [
      ["司机安全培训报名", "请各车队汇总参加安全培训的司机名单，于周五下班前提交给站点。"],
      ["Driver safety training registration", "Send the station your fleet’s list of drivers attending safety training by the end of Friday."],
      ["Inscripción a la formación de seguridad para conductores", "Envía a la estación la lista de conductores inscritos en la formación antes de que termine el viernes."],
    ],
  },
  {
    id: "old-handoff", hoursAgo: 19, status: "withdrawn", audience: newYork,
    copy: [
      ["旧版站点交接通知", "请按原时段办理站点交接。"],
      ["Previous station handoff notice", "Use the original time slot for the station handoff."],
      ["Aviso anterior de entrega en la estación", "Realiza la entrega en la estación en el horario original."],
    ],
  },
  {
    id: "dispatch-training", hoursAgo: 23, status: "draft", audience: { targetScope: "selected", organizationIds: ["org-2"], roleIds: manager },
    copy: [["下周调度培训安排", "请提前准备一组真实调度案例，供站点交流。"]],
  },
  {
    id: "cold-weather", hoursAgo: 25, status: "published", audience: { targetScope: "selected", organizationIds: ["org-2", "org-4"], roleIds: leadership },
    copy: [
      ["低温天气装备检查", "出车前检查车辆和保暖装备，遇到结冰路面及时通知调度。"],
      ["Cold-weather equipment check", "Check vehicles and cold-weather gear before departure. Report icy roads to dispatch."],
      ["Revisión de equipos para clima frío", "Revisa los vehículos y el equipo de abrigo antes de salir. Avisa al equipo de despacho si hay hielo en la vía."],
    ],
  },
  {
    id: "ticket-response", hoursAgo: 29, status: "published", audience: { targetScope: "all", roleIds: ["role-manager", "role-support"] },
    copy: [
      ["工单响应时间提醒", "优先处理当天到期的工单。需跨车队协助时，在工单里注明联系人。"],
      ["Ticket response reminder", "Prioritize tickets due today. If another fleet needs to help, add a contact to the ticket."],
      ["Recordatorio de respuesta a incidencias", "Prioriza las incidencias que vencen hoy. Si necesitas ayuda de otra flota, añade un contacto al caso."],
    ],
    previous: [
      [["工单处理安排", "请按截止时间处理待办工单。"], ["Ticket handling schedule", "Handle open tickets in deadline order."], ["Orden de gestión de incidencias", "Gestiona las incidencias abiertas por orden de vencimiento."]],
      [["工单优先级提醒", "先处理当天到期的工单。"], ["Ticket priority reminder", "Handle tickets due today first."], ["Prioridad de incidencias", "Atiende primero las incidencias que vencen hoy."]],
    ],
  },
  {
    id: "inbound-register", hoursAgo: 2, status: "published", delayPhoneReminder: true, audience: allManagers,
    copy: [
      ["站点到货登记通知", "下一班次请从实时看板核对到货批次，完成登记后再分配派送。"],
      ["Station inbound registration", "Next shift, verify inbound batches on the live dashboard and register them before assigning deliveries."],
      ["Registro de llegadas a la estación", "En el próximo turno, verifica los lotes entrantes en el tablero y regístralos antes de asignar las entregas."],
    ],
  },
  {
    id: "holiday-coverage", hoursAgo: 33, status: "draft", audience: allLeadership,
    copy: [
      ["节后值班安排征集", "请各车队提供节后第一天的值班联系人和可用时间。"],
      ["Post-holiday duty coverage", "Send your contact and their availability for the first day after the holiday."],
    ],
  },
  {
    id: "fleet-support", hoursAgo: 38, status: "published", audience: { targetScope: "selected", organizationIds: ["org-1", "org-3"], roleIds: manager }, read: true,
    copy: [
      ["高峰运力互助联络", "预计需要其他车队支援时，请向站点提供路区、预计件量和可交接时间。"],
      ["Peak capacity support", "If you expect to need help from another fleet, send the station the zone, estimated parcel count, and available handoff time."],
      ["Apoyo de capacidad en hora punta", "Si necesitas apoyo de otra flota, indica a la estación la zona, la cantidad estimada de paquetes y la hora de entrega disponible."],
    ],
  },
]

function sampleImageSource(image: SampleImage) {
  // Deliberately undecodable PNG for the image failure state.
  if (image === "unavailable") return "data:image/png;base64,AA=="
  return `/assets/fleet-reminder/${image}.png`
}

export function manualSampleContent(copy: LocalizedCopy, attachments: SampleAttachment[] = []): AnnouncementContent {
  const translations: AnnouncementTranslations = {}
  for (const [index, language] of announcementLocales.entries()) {
    const version = copy[index]
    if (!version) continue
    const [title, body] = version
    const paragraphs = body ? body.split("\n") : []
    const content: AnnouncementNode[] = []
    for (let position = 0; position <= paragraphs.length; position++) {
      if (position > 0) {
        const line = paragraphs[position - 1]
        content.push({ type: "paragraph", content: line ? [{ type: "text", text: line }] : [] })
      }
      for (const { image, afterParagraph = paragraphs.length } of attachments) {
        if (position === afterParagraph) content.push({ type: "image", attrs: { src: sampleImageSource(image) } })
      }
    }
    const richText = { type: "doc", content } as const
    translations[language] = { title, richText, ...summarizeAnnouncement(richText) }
  }
  return { title: copy[0][0], body: copy[0][1], format: translations.zh?.format, translations }
}
