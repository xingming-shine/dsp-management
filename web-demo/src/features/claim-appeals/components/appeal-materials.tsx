"use client"

import { useState } from "react"
import Image from "next/image"
import { ChevronLeftIcon, ChevronRightIcon, FileTextIcon, PlayIcon, XIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { cn } from "@/lib/utils"
import type { AppealAttachment } from "../model"

function materialKind(file: AppealAttachment) {
  const extension = file.name?.split(".").pop()?.toLowerCase()
  if (file.type.startsWith("image/") || ["jpg", "jpeg", "png"].includes(extension ?? "")) return "image"
  if (file.type.startsWith("video/") || ["mp4", "mov"].includes(extension ?? "")) return "video"
  if (file.type === "application/pdf" || extension === "pdf") return "pdf"
  return "file"
}

export function AppealMaterials({ title, files, size = "default" }: { title: string; files: AppealAttachment[]; size?: "default" | "compact" | "timeline" }) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null)
  const active = activeIndex === null ? null : files[activeIndex] ?? null
  const kind = active ? materialKind(active) : null
  return <div className="flex min-w-0 flex-col gap-2">
    <p className="text-xs text-muted-foreground">{title}</p>
    <ul className="flex flex-wrap gap-3">
      {files.map((file, index) => {
        const tileKind = materialKind(file)
        return <li key={file.id} className={cn("min-w-0", size === "timeline" ? "w-16" : size === "compact" ? "w-20" : "w-24")}>
          <button type="button" className="group flex w-full flex-col gap-1 text-left outline-none" aria-label={`预览${title} ${index + 1}`} onClick={() => setActiveIndex(index)}>
            <span className={cn("relative flex items-center justify-center overflow-hidden rounded-lg border bg-muted/50 group-hover:bg-brand-hover group-focus-visible:ring-1 group-focus-visible:ring-ring/40", size === "timeline" ? "size-16" : size === "compact" ? "size-20" : "size-24")}>
              {tileKind === "image" && file.previewUrl ? <Image src={file.previewUrl} alt="" fill unoptimized sizes={size === "timeline" ? "64px" : size === "compact" ? "80px" : "96px"} className="object-cover" /> : null}
              {tileKind === "video" && file.previewUrl ? <video src={`${file.previewUrl}#t=0.1`} preload="metadata" muted playsInline aria-hidden="true" className="size-full object-cover" /> : null}
              {(tileKind !== "image" && tileKind !== "video") || !file.previewUrl ? <FileTextIcon className="size-8 text-muted-foreground" aria-hidden="true" /> : null}
              {tileKind === "video" && <span className="absolute inset-0 flex items-center justify-center bg-black/20"><PlayIcon className="size-7 fill-card text-card" aria-hidden="true" /></span>}
              {(tileKind === "pdf" || tileKind === "file") && <span className="absolute bottom-1 rounded-sm bg-card px-1 text-xs uppercase text-muted-foreground">{tileKind === "pdf" ? "PDF" : "FILE"}</span>}
            </span>
          </button>
        </li>
      })}
    </ul>
    <Dialog open={Boolean(active)} onOpenChange={(open) => { if (!open) setActiveIndex(null) }}>
      <DialogContent showCloseButton={false} overlayClassName="bg-black/70 supports-backdrop-filter:backdrop-blur-none" className="flex max-h-[calc(100dvh-32px)] min-h-0 w-full flex-col gap-3 overflow-hidden bg-transparent p-0 text-card ring-0 sm:max-w-4xl">
        <DialogHeader className="flex min-h-12 min-w-0 shrink-0 flex-row items-center justify-between gap-4">
          <div className="min-w-0">
            <DialogTitle className="truncate">{activeIndex === null ? "材料预览" : `${title} ${activeIndex + 1}`}</DialogTitle>
            <DialogDescription className="text-card/70">{active ? `${(active.size / 1024 / 1024).toFixed(1)} MB` : ""}</DialogDescription>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {active?.previewUrl && (kind === "pdf" || kind === "file") && <Button asChild variant="outline" size="sm" className="text-foreground"><a href={active.previewUrl} target="_blank" rel="noopener noreferrer">打开原文件</a></Button>}
            <Button type="button" variant="ghost" size="icon-sm" className="border-transparent bg-transparent text-card shadow-none hover:bg-card/10 hover:text-card" aria-label="关闭材料预览" onClick={() => setActiveIndex(null)}><XIcon /></Button>
          </div>
        </DialogHeader>
        <div key={active?.id} className="min-h-0 max-h-[min(70dvh,700px)] overflow-y-auto overscroll-contain bg-black/20" tabIndex={0} aria-label="材料原文件">
          {active?.previewUrl && kind === "image" && <div className="flex justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element -- The lightbox must display the original file at its natural dimensions. */}
            <img src={active.previewUrl} alt={activeIndex === null ? title : `${title} ${activeIndex + 1}`} className="block h-auto max-w-full self-start" />
          </div>}
          {active?.previewUrl && kind === "video" && <video key={active.previewUrl} src={active.previewUrl} controls playsInline preload="metadata" className="mx-auto block max-h-[min(70dvh,700px)] max-w-full" aria-label={activeIndex === null ? title : `${title} ${activeIndex + 1}`} />}
          {active?.previewUrl && kind === "pdf" && <iframe title={activeIndex === null ? title : `${title} ${activeIndex + 1}`} src={active.previewUrl} className="h-[min(70dvh,700px)] w-full border-0 bg-card" />}
          {active && (kind === "file" || !active.previewUrl) && <div className="flex min-h-72 flex-col items-center justify-center gap-4 text-center"><FileTextIcon className="size-10 text-card/70" aria-hidden="true" /><p className="text-sm">{activeIndex === null ? title : `${title} ${activeIndex + 1}`}</p>{!active.previewUrl && <p className="text-xs text-card/70">暂无可预览的文件内容</p>}</div>}
        </div>
        <div className="flex shrink-0 items-center justify-center gap-4 pb-1">
          <Button type="button" variant="outline" size="sm" className="text-foreground" disabled={activeIndex === null || activeIndex === 0} onClick={() => setActiveIndex((index) => index === null ? null : index - 1)}><ChevronLeftIcon data-icon="inline-start" />上一个</Button>
          <span className="min-w-12 text-center text-sm tabular-nums" aria-live="polite">{activeIndex === null ? 0 : activeIndex + 1} / {files.length}</span>
          <Button type="button" variant="outline" size="sm" className="text-foreground" disabled={activeIndex === null || activeIndex === files.length - 1} onClick={() => setActiveIndex((index) => index === null ? null : index + 1)}>下一个<ChevronRightIcon data-icon="inline-end" /></Button>
        </div>
      </DialogContent>
    </Dialog>
  </div>
}
