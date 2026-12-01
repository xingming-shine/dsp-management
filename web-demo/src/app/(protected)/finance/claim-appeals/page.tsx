import type { Metadata } from "next"
import { ClaimAppealsPage } from "@/features/claim-appeals/components/claim-appeals-page"

export const metadata: Metadata = { title: "理赔申诉查询" }

export default function Page() { return <ClaimAppealsPage /> }
