import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { registerHooks, stripTypeScriptTypes } from "node:module"
import test from "node:test"

// Load the same TypeScript services in an isolated process without a database or HTTP server.
const root = new URL("../src/", import.meta.url)
const hooks = registerHooks({
  resolve(name, context, next) {
    if (name.startsWith("@/") || (name.startsWith(".") && context.parentURL?.startsWith(root.href))) {
      const url = name.startsWith("@/") ? new URL(name.slice(2), root) : new URL(name, context.parentURL)
      if (!url.pathname.endsWith(".ts") && !url.pathname.endsWith(".json")) url.pathname += ".ts"
      return { shortCircuit: true, url: url.href }
    }
    return next(name, context)
  },
  load(url, context, next) {
    if (!url.startsWith(root.href)) return next(url, context)
    if (url.endsWith(".json")) return { format:"module", shortCircuit:true, source:"export default "+readFileSync(new URL(url),"utf8") }
    const source = stripTypeScriptTypes(readFileSync(new URL(url), "utf8"), { mode: "transform" })
    return { format: "module", shortCircuit: true, source }
  },
})
process.env.NEXT_PUBLIC_GOFO_MESSAGE_SANDBOX = "1"
const service = await import("../src/features/message-center/demo-service.ts")
const { permissionMatrix, matrixRoleIds } = await import("../src/features/system-management/permission-matrix.ts")
const { mockSession } = await import("../src/mocks/session.ts")
const scenes = await import("../src/features/message-center/message-scene.ts")
const { POST: register } = await import("../src/app/api/v1/message-center/scenes/register/route.ts")
hooks.deregister()
const defaults = structuredClone(service.roleSnapshot().policies)
// Configured roles cannot be deleted. Keep the candidate inactive between tests.
defaults["role-quality-auditor"] = { web: { login: false, grants: [] }, app: { login: false, grants: [] } }
const save = policies => service.saveRoleSnapshot(policies, service.roleSnapshot().version)
const scope = { viewer: "dsp", organizationId: "org-1" }
const version = { title: "test", body: "body" }
const publish = () => service.publishAnnouncement({
  ...version, translations: { zh: version, en: version, es: version },
  organizationId: scope.organizationId, roleIds: ["role-owner"], delayDuringRest: true,
}, true)
const inbox = platform => service.demoInbox(scope, null, platform).messages
test.afterEach(() => save(defaults))

test("check login and grants in the same role, organization and platform", () => {
  assert.deepEqual(service.fleetAccess("app", "org-1", "21683"), { messages: false, assistant: false })
  assert.deepEqual(service.fleetAccess("app", "org-3", "21683"), { messages: true, assistant: true })
  const roles = structuredClone(defaults)
  roles["role-owner"].app.login = false
  roles["role-manager"].app.grants = ["app.assistant.use"]
  save(roles)
  assert.deepEqual(service.fleetAccess("app", "org-1"), { messages: false, assistant: true })
  assert.throws(() => inbox("app"), { status: 403 })
  assert.equal(service.fleetAccess("web", "org-1").messages, true)
})

test("App revocation cancels queued reminders, Web still receives messages, restoration does not replay", () => {
  service.registerPhoneLanguage(scope, crypto.randomUUID(), "en", Date.now())
  const pending = publish()
  assert.ok(pending.phoneReminderAt)
  const roles = structuredClone(defaults)
  for (const id of ["role-manager", "role-owner"]) roles[id].app.login = false
  save(roles)
  const webOnly = publish()
  assert.equal(webOnly.phoneReminderAt, undefined)
  assert.ok(inbox("web").some(item => item.id === webOnly.id))
  for (const id of ["role-manager", "role-owner"]) roles[id].web.login = false
  save(roles)
  const neither = publish()
  save(defaults)
  assert.throws(() => service.simulatePhoneReminder(pending.id), { status: 409 })
  assert.equal(inbox("app").find(item => item.id === webOnly.id).phoneRemindedAt, undefined)
  assert.ok(!inbox("app").some(item => item.id === neither.id))
  service.markMessageRead(scope, webOnly.id, 1)
  assert.ok(inbox("app").find(item => item.id === webOnly.id).readAt)
})

test("reject conflicting writes, wrong-platform permissions and export without access", () => {
  const roles = structuredClone(defaults)
  assert.throws(() => service.saveRoleSnapshot(roles, -1), { status: 409 })
  roles["role-owner"].web.grants.push("app.messages.read")
  assert.throws(() => save(roles), { status: 400 })
  roles["role-owner"].web.grants.pop()
  roles["role-super-manager"].web.grants = ["system.feedback.export"]
  assert.throws(() => save(roles), { status: 400 })
  roles["role-super-manager"].web.grants = ["system.feedback.read"]
  save(roles)
  assert.deepEqual(service.managementAccess(), {
    permissions: false, feedback: true, exportFeedback: false, exportRecipients: false, applications: [],
  })
})

test("message and feedback resets preserve permissions and each other's data", () => {
  const roles = structuredClone(defaults)
  roles["role-finance"].app.login = true
  save(roles)
  const feedback = service.submitFeedback("org-1", "test feedback")
  service.resetMessageDemo()
  assert.ok(service.demoFeedback().some(row => row.id === feedback.id))
  const sent = publish()
  service.resetFeedbackDemo()
  assert.ok(inbox("app").some(row => row.id === sent.id))
  assert.ok(!service.demoFeedback().some(row => row.id === feedback.id))
  assert.equal(service.fleetAccess("app", "org-1", "21683").messages, true)
})

test("business links and driver details require separate business access", () => {
  const roles = structuredClone(defaults)
  for (const id of ["role-owner", "role-manager"]) roles[id].app.grants = ["app.messages.read"]
  save(roles)
  const record = inbox("app").find(item => item.kind === "delivery-exception")
  assert.equal(record.system.canNavigate, false)
  assert.equal(record.system.allowDriverDrill, false)
  assert.throws(() => service.systemMessageDetails("org-1", record.id, "drivers", undefined, "app"), { status: 403 })
  assert.ok(inbox("web").find(item => item.id === record.id).system.webPath)
})

test("all preset and new roles can save the entire catalog without changing initial grants", () => {
  assert.deepEqual(matrixRoleIds.map(id => [defaults[id].web.grants.length, defaults[id].app.grants.length]),
    [[32, 17], [22, 17], [20, 2], [9, 2], [2, 5], [37, 16]])
  const roles = structuredClone(defaults)
  for (const platform of ["web", "app"]) {
    const codes = permissionMatrix[platform].map(row => row.code)
    assert.equal(new Set(codes).size, platform === "web" ? 39 : 18)
    for (const policy of Object.values(roles)) policy[platform].grants = codes
  }
  save(roles)
  assert.deepEqual(service.roleSnapshot().policies, roles)
  assert.equal(service.fleetAccess("app", "org-1", "21683").messages, false)
})

test("use the active workspace roles for management without borrowing fleet grants", () => {
  const roles = structuredClone(defaults)
  const original = mockSession.systemRoleIds
  try {
    roles["role-super-manager"].web.grants = []
    roles["role-manager"].web.grants = ["system.feedback.read", "system.messages.manual"]
    save(roles)
    assert.deepEqual(service.managementAccess().applications, [])
    mockSession.systemRoleIds = ["role-manager"]
    assert.deepEqual(service.managementAccess(), {
      permissions: false, feedback: true, exportFeedback: false, exportRecipients: true,
      applications: [
        { appCode: "DSP", name: "DSP 系统", system: false, subjects: false, manual: true },
        { appCode: "SANDBOX", name: "隔离测试应用", system: false, subjects: false, manual: true },
      ],
    })
    const disabled = structuredClone(roles)
    disabled["role-manager"].web.login = false
    save(disabled)
    assert.deepEqual(service.managementAccess().applications, [])
    assert.equal(service.managementAccess().feedback, false)
  } finally {
    mockSession.systemRoleIds = original
  }
})

test("all applications share page permissions, including roles migrated from app-specific grants", () => {
  const roles = structuredClone(defaults)
  const original = mockSession.systemRoleIds
  try {
    mockSession.systemRoleIds = ["role-super-manager", "role-manager"]
    roles["role-super-manager"].web = { login: true, grants: ["system.messages.subjects"], messageApps: [] }
    roles["role-manager"].web = { login: true, grants: ["system.messages.manual"], messageApps: ["SANDBOX"] }
    save(roles)
    const pages = () => service.managementAccess().applications.map(a => [a.appCode, a.system, a.subjects, a.manual])
    assert.deepEqual(pages(), [["DSP", false, true, true], ["SANDBOX", false, true, true]])
    assert.ok(!JSON.stringify(service.roleSnapshot().policies).includes("messageApps"))
    roles["role-manager"].web.login = false
    save(roles)
    assert.deepEqual(pages(), [["DSP", false, true, false], ["SANDBOX", false, true, false]])
    roles["role-super-manager"].web.grants = []
    save(roles)
    assert.deepEqual(pages(), [])
    for (const code of ["DSP", "SANDBOX"]) {
      assert.throws(() => service.withManagementApplication(code, service.demoHistory), { status: 403 })
    }
  } finally {
    mockSession.systemRoleIds = original
  }
})

test("parallel application workspaces isolate subjects, rules, publications, read state and reset", async () => {
  const run = service.withManagementApplication
  const initial = service.demoMessageSettings()[0]
  const dsp = publish()
  const sandbox = await run("SANDBOX", async () => {
    const result = publish()
    service.saveMessageRule(initial.kind, { ...initial, description: "isolated" }, scenes.sceneVersions(scenes.sceneOf(initial)))
    await Promise.resolve()
    service.setMessageSubjectEnabled(initial.subjectId, false)
    assert.equal(service.demoMessageSettings()[0].description, "isolated")
    assert.equal(service.demoMessageSubjects().find(s => s.id === initial.subjectId).enabled, false)
    assert.equal(inbox("web").some(item => item.id === dsp.id), false)
    service.markMessageRead(scope, result.id, 1)
    assert.ok(inbox("app").find(item => item.id === result.id).readAt)
    return result
  })
  assert.equal(service.demoMessageSettings()[0].description, initial.description)
  assert.equal(service.demoMessageSubjects().find(s => s.id === initial.subjectId).enabled, true)
  assert.equal(inbox("web").some(item => item.id === sandbox.id), false)
  assert.equal(inbox("app").find(item => item.id === dsp.id).readAt, null)
  run("SANDBOX", service.resetMessageDemo)
  assert.ok(inbox("web").some(item => item.id === dsp.id))
  assert.throws(() => run("UNREGISTERED", publish), { status: 403 })
})

test("seeded inbox routes keep the same business ID on both clients", () => {
  service.seedMessageInbox(scope.organizationId)
  const mobile = new Map(inbox("app").map(item => [item.id, item]))
  const samples = inbox("web").filter(item => item.id.startsWith("app-inbox-preview-"))
  assert.equal(new Set(samples.map(item => item.kind)).size, 15)
  for (const { id, kind, system } of samples) {
    const { request } = scenes.preset(kind)
    assert.equal(system.sceneCode, request.sceneCode)
    assert.ok(system.businessId)
    assert.equal(mobile.get(id).system.businessId, system.businessId)
    if (system.webPath) {
      const query = new URL(system.webPath, "https://example.invalid").searchParams
      assert.equal(query.get("businessId"), system.businessId)
      if (kind.startsWith("claim-")) assert.equal(query.get("appealId"), system.businessId)
    }
  }
})

test("all 15 preset guides reproduce the original requests and can be edited", () => {
  const rules = service.messagePreviewSettings().filter(rule => scenes.preset(rule.kind))
  assert.equal(rules.length, 15)
  for (const rule of rules) {
    const scene = scenes.sceneOf(rule)
    const seed = scenes.preset(rule.kind)
    const example = scenes.sceneExample(scene, rule.kind)
    assert.deepEqual(scenes.sceneRegistration(scene),seed.registration)
    assert.deepEqual(rule.variables,scene.variables.map(f=>f.name))
    assert.deepEqual(Object.keys(rule.metricNames.summary),scene.metrics.map(f=>f.code))
    assert.deepEqual(Object.keys(rule.metricNames.drivers),scene.driverMetrics.map(f=>f.code))
    assert.equal(rule.supportsDriverDrill,scene.supportDriverDetail)
    const replay = service.registerSystemScene({
      appCode: "DSP", sceneCodes: [scene.sceneCode], sourceSystem: scene.sourceSystem,
    },seed.registration)
    assert.equal(replay.outcome, "UNCHANGED", scene.sceneCode)
    assert.deepEqual(example, seed.request)
    assert.ok(example.businessId)
    const { businessId, ...rest } = example
    assert.equal(scenes.eventError(scene, rest), undefined)
    for (const invalid of [{ ...rest, businessRef: { type: "TASK", id: businessId } },
      ...["", null, 7, "a/b", "x".repeat(65)].map(id => ({ ...rest, businessId: id }))]) {
      assert.ok(scenes.eventError(scene, invalid), scene.sceneCode)
    }
    assert.equal(scenes.eventError(scene, example), undefined, scene.sceneCode)
    assert.equal(scenes.sceneError(scene, scene), undefined, scene.sceneCode)
    const { subjectId, title, body, translations, metricNames, enabled, allowDriverDrill, roleIds, delayDuringRest } = rule
    const saved = service.saveMessageRule(rule.kind, {
      subjectId, title, body, translations, metricNames, enabled, allowDriverDrill, roleIds, delayDuringRest, targetScope: "all", organizationIds: [],
    }, scenes.sceneVersions(scene))
    assert.equal(saved.scene.version, 2)
  }
})

const grant={appCode:"DSP",sourceSystem:"DMS",sceneCodes:["NEW_TASK","DAILY_SHIFT"],
  presentation:{NEW_TASK:{web:"dashboard",app:"tasks",cards:[{code:"qty",format:"raw",unit:"件"}]}}}
const registration={sourceSystem:"DMS",sceneCode:"NEW_TASK",sceneName:"新任务",
  variables:[{name:"件量",code:"qty",example:0}],
  metrics:[{name:"件数",code:"qty",example:36}],supportDriverDetail:false}

test("the registration endpoint enforces service identity, application isolation and grouped definitions", async () => {
  const old=process.env.DSP_MESSAGE_REGISTRATION_GRANTS
  const post=(body,token="service")=>register(new Request("http://localhost/api/v1/message-center/scenes/register",{
    method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body)
  }))
  try{
    delete process.env.DSP_MESSAGE_REGISTRATION_GRANTS
    assert.equal((await post(registration)).status,503)
    const binding = {...grant,token:"service",appCode:"SANDBOX"}
    process.env.DSP_MESSAGE_REGISTRATION_GRANTS=JSON.stringify([binding,binding])
    assert.equal((await post(registration)).status,403)
    process.env.DSP_MESSAGE_REGISTRATION_GRANTS=JSON.stringify([binding])
    assert.equal((await post(registration,"invalid")).status,401)
    assert.equal((await post({...registration,sourceSystem:"CLAIM"})).status,403)
    assert.equal((await post({...registration,sceneCode:"OTHER"})).status,403)
    for(const extra of [{cards:[]},{app:"tasks"},{web:"dashboard"},{appCode:"DSP"},{enabled:true},{variables:[...registration.variables,...registration.variables]},
      {variables:[{...registration.variables[0],example:null}]}, {variables:[{...registration.variables[0],code:"constructor"}]}]){
      assert.equal((await post({...registration,...extra})).status,400)
    }
    assert.equal((await (await post(registration)).json()).outcome,"CREATED")
    assert.equal((await (await post(registration)).json()).outcome,"UNCHANGED")
    assert.equal((await (await post({...registration,sceneName:"更名"})).json()).outcome,"UPDATED")
    assert.equal(service.isSystemMessageKind("scene:NEW_TASK"),false)
    const driverMetrics=[{code:"qty",name:"司机件数",example:2}]
    for (const extra of [{driverMetrics},{supportDriverDetail:true},{supportDriverDetail:"false"},
        {metrics:[...registration.metrics,...registration.metrics]},{periodType:"DAY"},{definitionVersion:1},
        ...["type","required","minimum","maximum","maxLength"].map(k=>({variables:[{...registration.variables[0],[k]:1}]}))]){
      assert.equal((await post({...registration,...extra})).status,400)
    }
    const result=await (await post({...registration,sceneCode:"DAILY_SHIFT",supportDriverDetail:true,driverMetrics})).json()
    assert.equal(result.outcome,"CREATED")
    assert.equal(Object.hasOwn(result,"definitionVersion"),false)
    service.withManagementApplication("SANDBOX",()=>{
      const rule=service.messagePreviewSettings().find(r=>r.kind==="scene:DAILY_SHIFT")
      assert.equal(rule.supportsDriverDrill,true)
      assert.equal(rule.metricNames.drivers.qty.zh,"司机件数")
      assert.equal(rule.content.previewDrivers[0].metrics[0].value,2)
      assert.deepEqual(rule.variables,["件量"])
    })
    service.withManagementApplication("SANDBOX",service.resetMessageDemo)
  }finally{
    if(old===undefined)delete process.env.DSP_MESSAGE_REGISTRATION_GRANTS
    else process.env.DSP_MESSAGE_REGISTRATION_GRANTS=old
  }
})

test("custom scenes validate input, scope, version and per-publication snapshots", () => {
  const scene = { ...scenes.emptyScene, name: "新任务", sceneCode: "NEW_TASK",
    web: "dashboard", app: "tasks", variables:registration.variables,metrics:registration.metrics,
    cards: [{code: "qty", format: "raw", unit: "件"}] }
  const kind = "scene:NEW_TASK"
  const zh = { title:"任务", body:"任务 {件量}" }
  const input = { ...zh, translations: { zh, en: { title: "Task", body: "Task {件量}" }, es: { title: "Tarea", body: "Tarea {件量}" } },
    subjectId: service.demoMessageSettings()[0].subjectId, organizationIds: [], targetScope: "all", roleIds: ["role-owner"],
    enabled: true, allowDriverDrill: false, delayDuringRest: false, metricNames: {summary: {qty: {zh:"件数",en:"Count",es:"Cantidad"}}, drivers:{}} }
  assert.throws(()=>service.saveMessageRule(kind,input,scenes.sceneVersions(scene)),{status:404})
  for (const invalid of [{businessRefType:"TASK"}, {businessId:"TASK01"}]) {
    assert.throws(() => service.registerSystemScene(grant, {...registration,...invalid}), {status:400})
  }
  assert.equal(service.registerSystemScene(grant,registration).enabled,false)
  assert.equal(service.publishSystemDemo(kind,"org-1",false,"before").status,"skipped")
  const settings=scenes.sceneVersions(scene)
  for(const props of [{app:"none"},{web:"none"},{cards:[]},{cards:[{code:"qty",format:"percent",unit:"kg"}]},{name:"改名"},{sourceSystem:"CLAIM"},{fields:[]},{period:"DAY"},{detail:"daily-report"}]){
    assert.throws(()=>service.saveMessageRule(kind,input,{...settings,...props}),{status:400})
  }
  const saved = service.saveMessageRule(kind, input, settings)
  assert.deepEqual(service.registerSystemScene(grant,registration),{outcome:"UNCHANGED",sceneCode:"NEW_TASK",enabled:true})
  assert.throws(()=>service.registerSystemScene(grant,{...registration,variables:[]}),{status:409})
  assert.throws(()=>service.registerSystemScene(grant,{...registration,metrics:[]}),{status:409})
  assert.equal(service.withManagementApplication("SANDBOX", () => service.isSystemMessageKind(kind)), false)
  const event = { ...scenes.sceneExample(scene, kind), organizationId: "org-1", businessId: "TASK:123" }
  assert.deepEqual(event.variables, [{code:"qty",value:0}])
  for (const variables of [[{code:"qty",value:0,extra:true}],...[null, [], {}, " ", undefined].map(value=>[{code:"qty",value}]),{}, {qty:[]}, {qty:7,unknown:true}, {qty:null}, {qty:" "}]) {
    assert.throws(() => service.publishSystemDemo(kind, "org-1", false, "bad", {...event,variables}))
  }
  event.variables[0].value = 7
  event.metrics[0].value = 0
  const sent = service.publishSystemDemo(kind, "org-1", false, "good", event)
  const unbound = { ...event, eventId: "EVT-NO-ID" }
  delete unbound.businessId
  const general = service.publishSystemDemo(kind, "org-1", false, "general", unbound)
  for (const platform of ["web","app"]) {
    const item = inbox(platform).find(row => row.id === general.id)
    assert.equal(item.system.businessId, undefined)
    assert.equal(item.system.canNavigate, true)
    assert.equal(item.system.webPath, "/live-dashboard?org=org-1")
    assert.equal(item.system.appTarget, "tasks")
    assert.equal(item.translations.es.body, "Tarea 7")
  }
  const upgrade={...registration,variables:[{...registration.variables[0],example:false}]}
  assert.equal(service.registerSystemScene(grant,upgrade).outcome,"UPDATED")
  assert.throws(()=>service.registerSystemScene(grant,{...registration,variables:[]}),{status:409})
  const updated=service.demoMessageSettings().find(r=>r.kind===kind)
  assert.deepEqual(updated.translations,input.translations)
  assert.deepEqual(updated.scene.cards,scene.cards)
  assert.equal(updated.enabled,true)
  assert.equal(scenes.sceneExample(updated.scene,kind).variables[0].value,false)
  assert.throws(()=>service.saveMessageRule(kind,input,scenes.sceneVersions(saved.scene)),{status:409})
  const latest=scenes.sceneVersions(updated.scene,2)
  assert.throws(()=>service.saveMessageRule(kind,{...input,metricNames:{...input.metricNames,summary:{}}},latest),{status:400})
  const next = service.saveMessageRule(kind, { ...input, enabled:false }, latest)
  assert.equal(next.scene.app,"tasks")
  assert.equal(next.scene.web,"dashboard")
  assert.deepEqual(next.scene.cards,scene.cards)
  assert.equal(next.scene.version, 2)
  assert.throws(() => service.saveMessageRule(kind, input, latest), {status:409})
  assert.equal(service.publishSystemDemo(kind, "org-1", false, "off").status, "skipped")
  for (const platform of ["web","app"]) {
    const message = inbox(platform).find(item => item.id === sent.id)
    assert.equal(message.translations.es.body,"Tarea 7")
    assert.equal(message.system.sceneVersion,1)
    assert.equal(message.system.definitionVersion,1)
    assert.equal(message.system.appTarget,"tasks")
    assert.equal(message.system.sceneCode, "NEW_TASK")
    assert.equal(message.system.businessId, "TASK:123")
    if (platform === "web") {
      const url = new URL(message.system.webPath, "https://example.invalid")
      assert.equal(url.searchParams.get("businessId"), "TASK:123")
      assert.equal(url.searchParams.get("org"), "org-1")
    }
    assert.equal(message.system.metrics[0].translations.en.label,"Count")
    assert.equal(String(message.system.metrics[0].value),"0 件")
  }
})

test("events validate optional driver snapshots separately from summary values",()=>{
  const scene=scenes.sceneOf(service.messagePreviewSettings().find(r=>r.kind==="delivery-exception"))
  const event=scenes.sceneExample(scene,"delivery-exception")
  assert.equal(event.variables[0].value,13)
  assert.equal(event.metrics[0].value,3)
  assert.equal(scene.driverMetrics[0].example,5)
  assert.equal(scenes.eventError(scene,event),undefined)
  const driver = event.drivers[0]
  assert.equal(scenes.eventError(scene, {...event, drivers:[]}), undefined)
  assert.equal(scenes.eventError(scene, {...event, drivers:[driver,{...driver,driverId:"driver-b"}]}), undefined)
  for (const drivers of [null, {}, [driver,driver], [null], [{...driver,driverId:""}], [{...driver,driverName:" "}],
    [{...driver,other:"x"}], [{...driver,metrics:[]}], [{...driver,metrics:event.metrics}],
    [{...driver,metrics:[...driver.metrics,driver.metrics[0]]}], [{...driver,metrics:[{code:"bad",value:false}]}]]) {
    assert.ok(scenes.eventError(scene,{...event,drivers}))
  }
  for(const bad of [{dataRef:{}},{driverMetrics:[]},{metrics:[]},{variables:{}},
    {metrics:[...event.metrics,{code:"exceptionCount",value:13}]},{variables:[{code:"refused",value:3}]},
    {metrics:[...event.metrics,{code:"refused",value:8}]},{metrics:event.metrics.slice(1)}]){
    assert.ok(scenes.eventError(scene,{...event,...bad}))
  }
  const reverse={...event,metrics:[...event.metrics].reverse(),variables:[{code:"exceptionCount",value:false}]}
  assert.equal(scenes.eventError(scene,reverse),undefined)
  const rule=service.messagePreviewSettings().find(r=>r.kind==="delivery-exception")
  const content=scenes.sceneContent(rule,scene,rule.content,reverse)
  assert.equal(content.sampleVariables[scene.variables[0].name],"false")
  assert.deepEqual(content.metrics.map(x=>x.code),scene.metrics.map(x=>x.code))
  for (const code of ["driverId","driverName"]) {
    assert.ok(scenes.sceneError({...scene,driverMetrics:[{code,name:code,example:"D"}]}))
  }
  const empty={...scenes.emptyScene,sceneCode:"EMPTY",name:"空组"}
  const request=scenes.sceneExample(empty,"scene:EMPTY")
  assert.ok(scenes.eventError(empty,{...request,drivers:[driver]}))
  assert.deepEqual(request.metrics,[])
  assert.deepEqual(request.variables,[])
  assert.ok(scenes.eventError(empty,{...request,metrics:{}}))
  assert.equal(scenes.eventError(empty,request),undefined)
  assert.ok(scenes.eventError(empty,{...request,metrics:undefined}))
})

test("snapshots are private, immutable, scoped to the publication and independent of businessId",()=>{
  const sceneCode="DRIVER_SUMMARY"
  const kind="scene:"+sceneCode
  const input={...registration,sceneCode,supportDriverDetail:true,
    driverMetrics:[{code:"refused",name:"司机拒收",example:99}]}
  const access={...grant,sceneCodes:[sceneCode],presentation:{[sceneCode]:{detail:"delivery-exception",web:"claims",app:"problem-case"}}}
  assert.throws(()=>service.registerSystemScene(access,input),{status:403})
  service.registerSystemScene({...access,driverDetails:["delivery-exception"]},input)
  const rule=service.messagePreviewSettings().find(r=>r.kind===kind)
  const copy={title:"测试",body:"{件量}"}
  const labels={zh:"件数",en:"Cases",es:"Casos"}
  service.saveMessageRule(kind,{
    ...copy,translations:{zh:copy,en:copy,es:copy},subjectId:service.demoMessageSettings().find(r=>r.subjectId).subjectId,
    enabled:true,targetScope:"all",organizationIds:[],roleIds:["role-owner"],delayDuringRest:false,allowDriverDrill:true,
    metricNames:{summary:{qty:labels},drivers:{refused:labels}},
  },scenes.sceneVersions(rule.scene))
  const request={...scenes.sceneExample(rule.scene,kind),organizationId:"org-1"}
  const row = {driverId:"driver-a",driverName:"Saved name",metrics:[{code:"refused",value:0}]}
  const send = (id, patch) => service.publishSystemDemo(kind,"org-1",false,id,{...request,eventId:id,...patch})
  assert.throws(()=>send("other-fleet",{drivers:[{...row,driverId:"driver-c"}]}),{status:422})
  const unbound = {...request,drivers:[structuredClone(row)]}
  delete unbound.businessId
  const sent=service.publishSystemDemo(kind,"org-1",false,"driver-ok",unbound)
  unbound.drivers[0].metrics[0].value=999
  const empty=send("driver-empty",{drivers:[]})
  const noRows=structuredClone(request)
  delete noRows.drivers
  const summary=service.publishSystemDemo(kind,"org-1",false,"summary",noRows)
  const first=send("same-1",{drivers:[row]})
  const second=send("same-2",{drivers:[{...row,metrics:[{code:"refused",value:false}]}]})
  for(const platform of ["web","app"]){
    const read=id=>service.systemMessageDetails("org-1",id,"drivers",undefined,platform)
    const card = inbox(platform).find(item=>item.id===sent.id).system
    assert.equal(card.canNavigate,false)
    assert.equal(card.allowDriverDrill,true)
    assert.equal(card.driverMetricNames.refused.es,"Casos")
    assert.ok(!JSON.stringify(card).includes("Saved name"))
    assert.deepEqual(read(sent.id).drivers,[row])
    assert.deepEqual(read(first.id).drivers,[row])
    assert.equal(read(second.id).drivers[0].metrics[0].value,false)
    for(const {id} of [summary,empty]){
      assert.equal(inbox(platform).find(m=>m.id===id).system.allowDriverDrill,false)
      assert.throws(()=>read(id),{status:403})
    }
    assert.throws(()=>service.systemMessageDetails("org-2",sent.id,"drivers",undefined,platform),{status:404})
  }
})

test("preset simulation uses incoming driver values in registered order without an external lookup",()=>{
  const kind="delivery-exception"
  const rule=service.messagePreviewSettings().find(r=>r.kind===kind)
  const event={...scenes.sceneExample(scenes.sceneOf(rule),kind),organizationId:"org-1"}
  delete event.businessId
  event.drivers[0].metrics[0].value=123
  event.drivers[0].metrics.reverse()
  const sent=service.publishSystemDemo(kind,"org-1",false,"preset-rows",event)
  for(const platform of ["web","app"]){
    const result=service.systemMessageDetails("org-1",sent.id,"drivers",undefined,platform)
    assert.equal(result.drivers.length,2)
    assert.deepEqual(result.drivers[0].metrics[0],{code:"exceptionCount",value:123})
  }
})

test("each driver query returns only the registered values and fixed identities on both platforms", () => {
  for (const platform of ["app", "web"]) {
    const messages = inbox(platform)
    for (const kind of ["pod-alert", "delivery-exception", "daily-report", "monthly-drivers"]) {
      const message = messages.find(row => row.kind === kind && row.id.startsWith("app-inbox-preview-"))
      const scene = scenes.preset(kind).registration
      const result = service.systemMessageDetails("org-1", message.id, "drivers", undefined, platform)
      assert.equal(Object.hasOwn(result,"businessId"),false)
      assert.equal(result.drivers.length, 2)
      assert.deepEqual(result.drivers[0].metrics, scene.driverMetrics.map(({code,example}) => ({code,value:example})))
      for (const row of result.drivers) {
        assert.deepEqual(Object.keys(row), ["driverId", "driverName", "metrics"])
        assert.deepEqual(row.metrics.map(m => m.code), scene.driverMetrics.map(f => f.code))
        assert.ok(row.driverId && row.driverName)
      }
    }
  }
})

test("manual drafts, publishing and updates enforce 200/5000 per translation", () => {
  const copy = { title: "题".repeat(200), body: "文".repeat(5000) }
  const input = { ...copy, translations: { zh: copy, en: copy, es: copy }, organizationId: "org-1" }
  const draft = service.saveAnnouncementDraft(input)
  const sent = service.publishAnnouncementDraft(draft.id)
  for (const language of ["zh", "en", "es"]) {
    for (const field of ["title", "body"]) {
      const over = { ...copy, [field]: copy[field] + "x" }
      const bad = { ...input, translations: { ...input.translations, [language]: over } }
      const error = field === "title" ? /200 个字符/ : /5000 个字符/
      assert.throws(() => service.saveAnnouncementDraft(bad), error)
      assert.throws(() => service.publishAnnouncement(bad), error)
      assert.throws(() => service.updateAnnouncement(sent.id, bad, 1), error)
    }
  }
  service.updateAnnouncement(sent.id, input, 1)
})

test("system templates and resolved messages enforce 200/5000 without clipping valid content", () => {
  const sceneCode = "CONTENT_LIMITS"
  const kind = "scene:" + sceneCode
  const variables = [{code:"heading", name:"标题", example:"示例标题"}, {code:"text", name:"正文", example:"示例正文"}]
  service.registerSystemScene({...grant, sceneCodes:[sceneCode]}, {...registration, sceneCode, variables, metrics:[]})
  const rule = service.messagePreviewSettings().find(item => item.kind === kind)
  const settings = scenes.sceneVersions(rule.scene)
  const copy = { title:"题".repeat(200), body:"文".repeat(5000) }
  const template = {title:"{标题}", body:"{正文}"}
  const input = {
    ...copy, translations:{zh:copy, en:template, es:copy},
    subjectId: service.demoMessageSettings().find(item=>item.subjectId).subjectId,
    targetScope:"all", organizationIds:[], roleIds:["role-owner"], metricNames:{summary:{},drivers:{}},
    enabled:true, allowDriverDrill:false, delayDuringRest:false,
  }
  for (const field of ["title", "body"]) {
    const over = {...copy, [field]:copy[field]+"x"}
    assert.throws(() => service.saveMessageRule(kind, {...input, translations:{...input.translations, es:over}}, settings), /Español/)
  }
  service.saveMessageRule(kind, input, settings)
  const event = {...scenes.sceneExample(rule.scene,kind), organizationId:"org-1"}
  function send(title, body, occurrence) {
    return service.publishSystemDemo(kind,"org-1",false,occurrence,{
      ...event, variables:[{code:"heading",value:title},{code:"text",value:body}],
    })
  }
  assert.throws(() => send(copy.title+"x",copy.body,"long-title"), { status:422, message:/English.*200 个字符/ })
  assert.throws(() => send(copy.title,copy.body+"x","long-body"), { status:422, message:/English.*5000 个字符/ })
  const sent = send(copy.title,copy.body,"valid")
  for (const platform of ["web","app"]) {
    const rows = inbox(platform).filter(message=>message.kind===kind)
    assert.equal(rows.length,1)
    assert.equal(rows[0].id,sent.id)
    assert.deepEqual(rows[0].translations.en,copy)
  }
})


test("card and driver metric names accept 200 characters at registration and in every translation", () => {
  const rule = service.messagePreviewSettings().find(r => r.kind === "delivery-exception")
  const scene = scenes.sceneOf(rule)
  const names = structuredClone(rule.metricNames)
  const { subjectId, title, body, translations, enabled, allowDriverDrill, roleIds, delayDuringRest } = rule
  const saveNames = metricNames => service.saveMessageRule(rule.kind, {
    subjectId, title, body, translations, enabled, allowDriverDrill, roleIds, delayDuringRest,
    metricNames, targetScope: "all", organizationIds: [],
  }, scenes.sceneVersions(scene))

  for (const [field, group] of [["metrics", "summary"], ["driverMetrics", "drivers"]]) {
    const first = scene[field][0]
    const renamed = n => ({ ...scene, [field]: [{ ...first, name: "量".repeat(n) }, ...scene[field].slice(1)] })
    assert.equal(scenes.sceneError(renamed(200)), undefined)
    assert.ok(scenes.sceneError(renamed(201)))
    const labels = names[group][first.code]
    for (const locale of ["zh", "en", "es"]) {
      labels[locale] = "量".repeat(201)
      assert.throws(() => saveNames(names), /1～200/)
      labels[locale] = "量".repeat(200)
    }
  }
  assert.ok(scenes.sceneError({ ...scene, variables: [{ ...scene.variables[0], name: "量".repeat(81) }] }))
  assert.deepEqual(saveNames(names).metricNames, names)
})

test("only explicitly agreed cross-terminal actions show a prompt, for authorized recipients", () => {
  const publishAction = (code, web, app) => {
    const kind = "scene:" + code
    service.registerSystemScene({ ...grant, sceneCodes:[code], presentation:{[code]:{web,app}} },
      {...registration,sceneCode:code})
    const rule=service.messagePreviewSettings().find(r=>r.kind===kind)
    const copy={title:code,body:"任务 {件量}"}
    const labels={zh:"件数",en:"Qty",es:"Cantidad"}
    service.saveMessageRule(kind,{
      ...copy,translations:{zh:copy,en:copy,es:copy},subjectId:service.demoMessageSettings().find(r=>r.subjectId).subjectId,
      organizationIds:[],targetScope:"all",roleIds:["role-owner"],delayDuringRest:false,enabled:true,
      allowDriverDrill:false,metricNames:{summary:{qty:labels},drivers:{}},
    },scenes.sceneVersions(rule.scene))
    const {id}=service.publishSystemDemo(kind,"org-1",false,code)
    return platform=>inbox(platform).find(item=>item.id===id).system
  }
  const appOnly=publishAction("APP_TASKS","app-guide","tasks")
  assert.equal(appOnly("web").canNavigate,true)
  assert.equal(appOnly("web").webPath,"")
  assert.equal(appOnly("app").appTarget,"tasks")
  const webOnly=publishAction("WEB_BOARD","dashboard","web-guide")
  assert.ok(webOnly("web").webPath)
  assert.equal(webOnly("app").canNavigate,true)
  const info=publishAction("NEWS_ONLY","none","none")
  for(const platform of ["web","app"])assert.equal(info(platform).canNavigate,false)
  const roles=structuredClone(defaults)
  for(const id of ["role-owner","role-manager"]) {
    roles[id].app.grants=roles[id].app.grants.filter(g=>g!=="app.tasks.read")
    roles[id].web.grants=roles[id].web.grants.filter(g=>g!=="live_dashboard.read")
  }
  save(roles)
  assert.equal(appOnly("web").canNavigate,false)
  assert.equal(webOnly("app").canNavigate,false)
})

test("agreed routes and prompts respect optional business IDs and never lead to another prompt",()=>{
  const valid={...scenes.emptyScene,sceneCode:"EXAMPLE",name:"操作示例"}
  for(const [web,app] of [["app-guide","web-guide"],["none","web-guide"],["app-guide","none"]])
    assert.ok(scenes.sceneError({...valid,web,app}))
  assert.deepEqual(scenes.publishedTargets({web:"claims",app:"claim-web"}),{web:"none",app:"none"})
  assert.deepEqual(scenes.publishedTargets({web:"dashboard",app:"problem-case"}),{web:"dashboard",app:"none"})
  const counts = { OPEN_BUSINESS:0, WEB_GUIDE:0 }
  for (const rule of service.messagePreviewSettings().filter(r=>scenes.preset(r.kind))) {
    const scene=scenes.sceneOf(rule)
    assert.equal(scenes.terminalAction(scene,"web").type,"OPEN_BUSINESS")
    counts[scenes.terminalAction(scene,"app").type]++
  }
  assert.deepEqual(counts,{OPEN_BUSINESS:11,WEB_GUIDE:4})
})


test("announcement receipts keep matched DSP pairs and the first reading across updates and withdrawal", () => {
  const content = { ...version, translations: { zh: version, en: version, es: version } }
  const { id } = service.publishAnnouncement({
    ...content, organizationIds: ["org-3", "org-1", "org-3"], roleIds: ["role-owner", "role-manager"],
  })
  const receipt = () => service.announcementReceipts(id)
  const user = () => {
    const matches = receipt().rows.filter(row => row.accountId === mockSession.user.id)
    assert.equal(matches.length, 1)
    return matches[0]
  }
  const sent = receipt().createdAt
  assert.deepEqual(user().fleets, [{ id: "org-1", name: "JAM-JJ" }, { id: "org-3", name: "ATL-LG" }])
  assert.deepEqual(user().roles, ["DSP Owner", "DSP Manager"])
  assert.equal(user().readAt, null)
  assert.equal(user().firstReadPlatform, undefined)
  service.markMessageRead(scope, id, 0, "web")
  assert.equal(user().readAt, null)
  const first = service.markMessageRead(scope, id, 1, "app")
  assert.ok(first.readAt)
  service.updateAnnouncement(id, content, 1)
  service.markInboxRead({ ...scope, organizationId: "org-3" }, "web")
  service.withdrawAnnouncement(id)
  assert.equal(receipt().status, "已撤回")
  assert.equal(receipt().createdAt, sent)
  assert.equal(user().readAt, first.readAt)
  assert.equal(user().firstReadPlatform, "app")
  const other = publish()
  service.markInboxRead(scope, "web")
  service.markMessageRead(scope, other.id, 1, "app")
  assert.equal(service.announcementReceipts(other.id).rows.find(row => row.accountId === mockSession.user.id).firstReadPlatform, "web")
})

test("receipt exports require manual and download access in the current application", () => {
  const { id } = publish()
  assert.throws(() => service.withManagementApplication("SANDBOX", () => service.announcementReceipts(id)), { status: 404 })
  const permissions = mockSession.permissions
  try {
    mockSession.permissions = permissions.filter(item => item !== "download_file")
    assert.throws(() => service.announcementReceipts(id), { status: 403 })
  } finally {
    mockSession.permissions = permissions
  }
  const roles = structuredClone(defaults)
  roles["role-super-manager"].web.grants = ["system.messages.rules"]
  save(roles)
  assert.throws(() => service.announcementReceipts(id), { status: 403 })
})

test("only alert totals suppress delivery, not zero breakdowns or driver values", () => {
  for (const kind of ["pod-alert", "delivery-exception"]) {
    const rule = service.messagePreviewSettings().find(item => item.kind === kind)
    const event = { ...scenes.sceneExample(scenes.sceneOf(rule), kind), organizationId: "org-1" }
    const total = event.variables[0]
    const before = service.demoHistory().length
    for (const value of [0, "0"]) {
      total.value = value
      const result = service.publishSystemDemo(kind, "org-1", true, "zero", event)
      assert.equal(result.status, "skipped")
      assert.equal(result.reason, "ZERO_RESULT")
      assert.equal(result.phoneReminderAt, undefined)
      assert.equal(service.demoHistory().length, before)
    }
    total.value = 1
    if (event.metrics.length) event.metrics[0].value = 0
    event.drivers[0].metrics[0].value = 0
    assert.equal(service.publishSystemDemo(kind, "org-1", false, "positive", event).status, "published")
  }
})

test("only registered phones at send time receive reminders, counted once per unread account", () => {
  const state = globalThis.dspMessageDemoState
  const previous = state.devices
  state.devices = []
  try {
    const noDevice = publish()
    assert.equal(noDevice.phoneReminderAt, undefined)
    assert.equal(inbox("app").find(item => item.id === noDevice.id).readAt, null)
    assert.equal(inbox("web").find(item => item.id === noDevice.id).phoneRemindedAt, undefined)

    const a = crypto.randomUUID(), b = crypto.randomUUID()
    service.registerPhoneLanguage(scope, a, "zh", 1)
    const lost = publish()
    service.registerPhoneLanguage({ ...scope, accountId: "21672" }, a, "es", 2)
    assert.equal(service.simulatePhoneReminder(lost.id).remindedCount, 0)

    service.registerPhoneLanguage(scope, a, "zh", 3)
    service.registerPhoneLanguage(scope, b, "en", 3)
    const pending = publish()
    service.registerPhoneLanguage(scope, b, "es", 4)
    assert.equal(service.simulatePhoneReminder(pending.id).remindedCount, 1)
    const delivered = device => service.demoInbox(scope, device, "app").messages.find(item => item.id === pending.id)
    assert.equal(delivered(a).phoneReminderLanguage, "zh")
    assert.equal(delivered(b).phoneReminderLanguage, "es")
    assert.equal(delivered(crypto.randomUUID()).phoneRemindedAt, undefined)
  } finally {
    state.devices = previous
  }
})

test("legacy receipt exports preserve matched IDs without using the current directory", () => {
  const { id } = publish()
  const publication = globalThis.dspMessageDemoState.publications.find(item => item.message.id === id)
  const account = publication.recipients.find(item => item.accountId === mockSession.user.id)
  delete account.receipt
  account.organizationIds = ["org-2", "org-1", "org-2"]
  const row = service.announcementReceipts(id).rows.find(item => item.accountId === account.accountId)
  assert.equal(row.name, "未知")
  assert.deepEqual(row.roles, ["未知"])
  assert.deepEqual(row.fleets, [{ id: "org-1", name: "未知" }, { id: "org-2", name: "未知" }])
})
