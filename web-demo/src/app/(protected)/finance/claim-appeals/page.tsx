import type { Metadata } from "next"
import { ClaimAppealsPage } from "@/features/claim-appeals/components/claim-appeals-page"

export const metadata: Metadata = { title: "理赔申诉查询" }

export default async function Page({ searchParams }: { searchParams: Promise<{ appealId?: string }> }) {
  const { appealId } = await searchParams
  return <ClaimAppealsPage initialAppealId={typeof appealId === "string" ? appealId : undefined} />
}
