export function demoLoginHomeHref(fleetId?: string) {
  const query = new URLSearchParams({ fleetReminder: "login" })
  if (fleetId) query.set("org", fleetId)
  return `/?${query}`
}
