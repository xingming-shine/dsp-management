"use client"

import { useState } from "react"
import { Field, FieldLabel } from "@/components/ui/field"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import type { DemoCatalog, DemoDriver } from "./demo-types"
import { DemoViewError, MessageInbox } from "./message-inbox"
import { useDemoView } from "./use-demo-view"

function DriverSelect({ drivers, driverId, onChange, id }: { drivers: DemoDriver[]; driverId: string; onChange: (id: string) => void; id: string }) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>司机</FieldLabel>
      <Select value={driverId} onValueChange={onChange}>
        <SelectTrigger id={id}><SelectValue placeholder="选择司机" /></SelectTrigger>
        <SelectContent><SelectGroup>{drivers.map((driver) => <SelectItem key={driver.id} value={driver.id}>{driver.name} · {driver.route}</SelectItem>)}</SelectGroup></SelectContent>
      </Select>
    </Field>
  )
}

export function DriverInboxPage() {
  const catalog = useDemoView<DemoCatalog>("view=catalog")
  const [selection, setSelection] = useState("")
  const driver = catalog.data?.drivers.find(({ id }) => id === selection) ?? catalog.data?.drivers[0]
  const fleet = catalog.data?.fleets.find(({ id }) => id === driver?.organizationId)
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 p-4">
      <div><h1 className="text-2xl font-semibold">司机消息</h1><p className="text-sm text-muted-foreground">司机端演示</p></div>
      {catalog.error ? <DemoViewError error={catalog.error} onRetry={catalog.reload} /> : null}
      {!catalog.data && !catalog.error ? <Skeleton className="h-40 w-full" aria-label="正在加载司机账号" /> : null}
      {catalog.data && driver ? (
        <>
          <DriverSelect id="driver-inbox-account" drivers={catalog.data.drivers} driverId={driver.id} onChange={setSelection} />
          <MessageInbox scope={{ viewer: "driver", driverId: driver.id }} title={`${fleet?.name ?? ""} 收件箱`} />
        </>
      ) : null}
    </main>
  )
}
