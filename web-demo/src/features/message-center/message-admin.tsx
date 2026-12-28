"use client"

import { useEffect, useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { ADMIN_SESSION_EXPIRED, MESSAGE_DEMO_URL } from "./demo-client"
import { MessageSettingsPage } from "./message-settings-page"

export function MessageAdmin({ authenticated, children }: { authenticated: boolean; children?: React.ReactNode }) {
  const router = useRouter()
  const [active, setActive] = useState(authenticated)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    if (!active) return
    function expire() {
      setActive(false)
      setError("登录已过期，请重新登录。")
    }
    window.addEventListener(ADMIN_SESSION_EXPIRED, expire)
    return () => window.removeEventListener(ADMIN_SESSION_EXPIRED, expire)
  }, [active])

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const fields = new FormData(event.currentTarget)
    setPending(true)
    setError("")
    try {
      const response = await fetch(`${MESSAGE_DEMO_URL}/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: String(fields.get("username")).trim(), password: fields.get("password") }),
        signal: AbortSignal.timeout(15000),
      })
      const result = await response.json()
      if (!response.ok) {
        setError(result.error || "登录失败，请重试。")
        return
      }
      setActive(true)
      router.refresh()
    } catch {
      setError("暂时无法连接，请稍后重试。")
    } finally {
      setPending(false)
    }
  }

  // Mount the polling views only while the management session is valid.
  if (active) return children ?? <MessageSettingsPage />

  return (
    <section className="flex flex-1 items-center justify-center py-8" aria-label="系统管理登录">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle><h1>登录系统管理</h1></CardTitle>
        </CardHeader>
        <CardContent>
          <form method="post" onSubmit={login} aria-busy={pending}>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="message-admin-user">账号</FieldLabel>
                <Input id="message-admin-user" name="username" autoComplete="username" defaultValue="admin"
                  autoCapitalize="none" required readOnly={pending} />
              </Field>
              <Field data-invalid={Boolean(error)}>
                <FieldLabel htmlFor="message-admin-password">密码</FieldLabel>
                <Input id="message-admin-password" name="password" type="password" autoComplete="current-password"
                  placeholder="请输入密码" required readOnly={pending} aria-invalid={Boolean(error)}
                  aria-describedby={error ? "admin-error" : undefined} />
                <FieldError id="admin-error">{error}</FieldError>
              </Field>
              <Button type="submit" disabled={pending}>
                {pending && <Spinner data-icon="inline-start" aria-label="正在登录" />}
                {pending ? "登录中…" : "登录"}
              </Button>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </section>
  )
}
