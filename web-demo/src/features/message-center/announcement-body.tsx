import Image from "next/image"
import { Fragment, type ReactNode } from "react"
import { cn } from "@/lib/utils"
import { announcementLink, isAnnouncementTextColor } from "./announcement-content"
import type { AnnouncementContent, AnnouncementNode } from "./demo-types"

type RenderImage = (src: string) => ReactNode

function renderNode(node: AnnouncementNode, index: number, image: RenderImage) {
  if (node.type === "text") {
    const color = node.marks?.find((mark) => mark.type === "textStyle")?.attrs.color
    const text = (node.marks ?? []).reduce<ReactNode>((child, mark) => {
      switch (mark.type) {
        case "bold": return <strong>{child}</strong>
        case "italic": return <em>{child}</em>
        case "underline": return <u>{child}</u>
        case "textStyle":
          return isAnnouncementTextColor(mark.attrs.color) ? <span style={{ color: mark.attrs.color }}>{child}</span> : child
        case "link": {
          const href = announcementLink(mark.attrs.href)
          return href ? <a href={href} target="_blank" rel="noopener noreferrer" className="text-(--announcement-blue) underline"
            style={isAnnouncementTextColor(color) ? { color } : undefined}>{child}</a> : child
        }
      }
    }, node.text)
    return <Fragment key={index}>{text}</Fragment>
  }
  if (node.type === "hardBreak") return <br key={index} />
  if (node.type === "image") return <Fragment key={index}>{image(node.attrs.src)}</Fragment>
  const children = node.content?.map((child, childIndex) => renderNode(child, childIndex, image))
  if (node.type === "paragraph") return <p key={index} className="min-h-lh whitespace-pre-wrap">{children}</p>
  if (node.type === "heading") return <h2 key={index} className="text-base font-semibold whitespace-pre-wrap">{children}</h2>
  if (node.type === "orderedList") return <ol key={index} start={node.attrs?.start} className="list-decimal ps-5">{children}</ol>
  if (node.type === "bulletList") return <ul key={index} className="list-disc ps-5">{children}</ul>
  return <li key={index}>{children}</li>
}

export function AnnouncementBody({ content, className, imageLabel = "消息配图", renderImage }: {
  content: Pick<AnnouncementContent, "body" | "image" | "richText">
  className?: string
  imageLabel?: string
  renderImage?: RenderImage
}) {
  if (!content.richText && !content.body && !content.image) return null
  const image = renderImage ?? ((src) => <Image src={src} alt={imageLabel} width={720} height={400} unoptimized className="h-auto max-w-full rounded-md" />)
  return <div className={cn("flex min-w-0 flex-col gap-2 wrap-anywhere", className)}>
    {content.richText ? content.richText.content.map((node, index) => renderNode(node, index, image)) : <>
      {content.body && <p className="whitespace-pre-wrap">{content.body}</p>}
      {content.image && image(content.image)}
    </>}
  </div>
}
