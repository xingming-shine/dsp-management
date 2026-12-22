"use client"

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"

export function MessageSubjectAvatar({ name, src, size = "sm", className }: { name: string; src?: string; size?: "sm" | "default" | "lg"; className?: string }) {
  return <Avatar size={size} className={className} aria-hidden="true">
    {src && <AvatarImage src={src} alt="" />}
    <AvatarFallback>{Array.from(name.trim()).slice(0, 2).join("") || "消息"}</AvatarFallback>
  </Avatar>
}
