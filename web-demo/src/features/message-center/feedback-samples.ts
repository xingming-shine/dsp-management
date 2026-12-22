import type { FeedbackEntry } from "./demo-types"
import { feedbackCutoff } from "./feedback.ts"

export function feedbackSamples(now = new Date()) {
  const rows: FeedbackEntry[] = []
  const day = 1440
  function add(userId: string, userName: string, org: number, minutesAgo: number, question: string,
    answer: string | null, source: FeedbackEntry["source"] = "App") {
    const time = now.getTime() - minutesAgo * 60000
    rows.push({
      id: `feedback-sample-${rows.length}`, organizationId: `org-${org}`, userId, userName, source,
      question, answer, createdAt: new Date(time).toISOString(), answeredAt: new Date(time + 3000).toISOString(),
    })
  }

  add("21672", "Alex Chen", 1, 9, "今天还有哪些派送异常需要处理？", "待核实 3 件，待补充凭证 2 件。\n进入「任务 → 问题件」，优先查看即将超时的记录。")
  add("21672", "Alex Chen", 1, 12, "查运单 GOFO12345678", "包裹已交给派送司机，目前派送中。")
  add("21672", "Alex Chen", 2, day, "理赔申诉提交以后在哪里看进度？", "进入「财务结算 → 理赔申诉查询」，按申诉工单号查看进度。", "Web")
  add("21672", "Alex Chen", 2, day + 2, "理赔申诉需要哪些材料？", "请按工单要求上传签收凭证和相关说明。")
  add("21683", "Morgan Lee", 3, 25, "昨天上传的签收照片一直显示审核中，今天重新上传后依然没有变化。\n运单号 GOFO78412368，请帮忙确认照片是否提交成功，还需要补充什么材料？", "请在问题件详情核对凭证状态。如已提交，请等待审核结果。", "Web")
  add("21683", "Morgan Lee", 1, day * 8, "如何补充凭证？", "请在问题件详情选择补充凭证。")
  add("21704", "Jordan Park", 3, 47, "司机注册审核需要多久？", null)
  add("21716", "Casey Brown", 4, 78, "Where can I see the weekly report?", "Open Operations and select the weekly view.", "Web")
  add("100101", "María García", 2, 102, "¿Dónde puedo ver las incidencias de hoy?", "Abre Tareas y selecciona Incidencias.")
  add("100102", "张晓敏", 1, 144, "问题件如何举证？", "打开「任务 → 问题件」，核对时限后上传照片并提交。")
  add("100103", "Alex Chen", 4, 202, "怎么查看司机的出勤情况？", "打开首页，选择司机查看出勤记录。")
  add("100104", "Sam Patel", 3, 340, "查运单", "请输入需要查询的运单编号。")
  add("100105", "Olivia Davis", 1, 481, "理赔申诉在哪里提交？", "请登录网页端，进入「财务结算 → 理赔申诉查询」。", "Web")
  add("100106", "Ben Miller", 2, day * 3, "怎么切换车队？", "点击首页左上角的车队名称即可切换。")
  add("100107", "Avery Wilson", 4, day * 27, "月度评分在哪里看？", "在运营数据中选择月度报表。")
  add("100108", "林涛", 3, day * 96, "如何修改联系方式？", "请在个人设置中查看账号信息。")
  const boundary = (now.getTime() - feedbackCutoff(now).getTime()) / 60000
  add("100109", "Mia Taylor", 1, boundary - day, "如何查询历史账单？", "进入财务结算，按账期查询。")
  add("100110", "Noah Evans", 2, boundary + day, "已过留存期的记录", "不应出现在查询结果中。")

  // Long multi-day thread, including an older match outside the first viewport.
  const history = [
    ["昨天的交接清单在哪里下载？", "在交接任务中查看清单。"],
    ["领件任务分配完了吗？", "请查看首页的未分配件量。"],
    ["如何查询当天的妥投率？", "在运营数据中选择当天查看。"],
    ["司机可以补交照片吗？", "请在问题件的处理时限内补交。"],
    ["怎么查询包裹轨迹？", "在任务页搜索运单号。"],
    ["司机今天请假，剩余任务怎么调整？", "先核对未领件任务，再选择其他出勤司机分配。"],
    ["派送异常提醒能关掉吗？", "可以在消息设置中为对应主体开启免打扰。"],
    ["周报为什么没有今天的数据？", "请核对报表所示的统计周期与更新时间。"],
    ["怎么查看月度司机表现？", "打开运营报表的月度司机表现消息，点击「司机明细」。"],
    ["地址不详该怎么登记？", "请在运单详情核对地址，再选择对应的异常原因。"],
    ["司机注册信息填错了怎么办？", "请先核对申请状态，联系申请人修改资料。"],
    ["想看上周每天的派送情况", "打开运营数据，选择上周的日期范围查看。"],
    ["怎么找到未读消息？", "在消息中心选择「仅看未读」。"],
    ["如何查看最近的交接清单？", "打开交接任务，按日期查找清单。"],
    ["Where can I check pickup progress?", "Check the pickup overview on the home page."],
    ["收件人拒收，要保留什么证明？", "请按问题件页面的要求上传凭证。"],
    ["看今日异常", "待核实 3 件，待补充凭证 2 件。"],
    ["新司机的培训在哪里看？", "请查看培训通知中的课程安排。"],
  ]
  history.forEach(([question, answer], i) => {
    add("21672", "Alex Chen", 1, day * (i + 3) + i * 23, question, answer, i % 2 ? "Web" : "App")
  })
  return rows
}
