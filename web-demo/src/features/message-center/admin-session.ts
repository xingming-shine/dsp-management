import { createHash, timingSafeEqual } from "node:crypto"
import { cookies } from "next/headers"
import { getIronSession } from "iron-session"

function digest(value: string) {
  return createHash("sha256").update(value).digest()
}

export function acceptsCredentials(username: unknown, password: unknown) {
  const expected = process.env.DSP_MESSAGE_ADMIN_PASSWORD
  return Boolean(expected && username === "admin" && typeof password === "string" &&
    timingSafeEqual(digest(password), digest(expected)))
}

export async function adminSession() {
  const jar = await cookies()
  const password = process.env.DSP_MESSAGE_ADMIN_PASSWORD
  if (!password) return null
  return getIronSession<{ authenticated?: boolean }>(jar, {
    cookieName: "dsp-message-admin",
    password: digest("dsp-message-session:" + password).toString("base64url"),
    ttl: 8 * 60 * 60,
    cookieOptions: {
      path: "/",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
    },
  })
}

export async function hasAdminAccess() {
  const session = await adminSession()
  return session ? session.authenticated === true : process.env.NODE_ENV !== "production"
}
