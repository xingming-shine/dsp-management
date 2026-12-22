import assert from "node:assert/strict"
import test from "node:test"
import { randomUUID } from "node:crypto"

// Run against two local production builds using an isolated test database.
const servers = (process.env.DSP_TEST_PORTS ?? "").split(",")
const password = process.env.DSP_MESSAGE_ADMIN_PASSWORD
const scope = { viewer: "dsp", organizationId: "org-1" }

async function request(index, query, body, admin = false, status = 200) {
  const url = new URL("/api/demo/message-center", `http://127.0.0.1:${servers[index]}`)
  url.search = new URLSearchParams(query)
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(admin && { Authorization: "Basic " + Buffer.from("admin:" + password).toString("base64") }),
    },
    body: body && JSON.stringify(body),
    redirect: "error",
  })
  const result = await response.json()
  assert.equal(response.status, status, result.error)
  return result
}

test("two production instances share inbox, updates, feedback and account preferences", { skip: !process.env.DSP_TEST_PORTS }, async () => {
  assert.ok(password && servers.length === 2 && servers.every(port => /^\d+$/.test(port)), "Set DSP_MESSAGE_ADMIN_PASSWORD and DSP_TEST_PORTS for two isolated local servers")
  const inbox = index => request(index, { view: "inbox", ...scope })
  const post = (index, action, data, admin) => request(index, {}, { action, ...data }, admin)
  await request(0, { view: "feedback", organizationId: "org-1" }, null, false, 401)
  await request(1, {}, { action: "reset" }, false, 401)
  const title = randomUUID()
  const translations = Object.fromEntries(["zh", "en", "es"].map(language => [language, { title, body: language }]))
  const { id } = await post(0, "publish-announcement", { translations, targetScope: "all", roleIds: ["role-manager"] }, true)
  const message = async index => (await inbox(index)).messages.find(item => item.id === id)
  assert.equal((await message(1)).readAt, null)
  const turn = { ...scope, id: randomUUID(), source: "App", sentAt: new Date().toISOString(), question: title, answer: "test" }
  await Promise.all([post(1, "read", { ...scope, messageId: id }), post(0, "feedback", turn)])
  await post(1, "feedback", turn)
  const feedback = await request(0, { view: "feedback" }, null, true)
  assert.equal(feedback.filter(row => row.question === title).length, 1)
  const readAt = (await message(0)).readAt
  assert.ok(readAt)
  translations.zh.title = title + "-updated"
  await post(0, "update-announcement", { id, revision: 1, translations }, true)
  const updated = await message(1)
  assert.equal(updated.readAt, readAt)
  assert.equal(updated.title, translations.zh.title)
  const subjectId = (await inbox(0)).subjects[0].id
  await post(1, "set-subject-muted", { ...scope, subjectId, muted: true })
  assert.ok((await inbox(0)).mutedSubjectIds.includes(subjectId))
  await post(0, "set-subject-muted", { ...scope, subjectId, muted: false })
  await post(1, "withdraw-announcement", { id }, true)
  assert.equal(await message(0), undefined)
})
