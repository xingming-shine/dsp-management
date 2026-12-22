"use client"

import { useId, useRef, useState } from "react"
import { BoldIcon, ChevronDownIcon, EraserIcon, HeadingIcon, ImagePlusIcon, ItalicIcon, LinkIcon, ListIcon, ListOrderedIcon, PaletteIcon, ReplaceIcon, Trash2Icon, UnderlineIcon } from "lucide-react"
import Image from "@tiptap/extension-image"
import { NodeSelection } from "@tiptap/pm/state"
import { EditorContent, useEditor, useEditorState } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import { Color, TextStyle } from "@tiptap/extension-text-style"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { announcementLink, announcementTextColors, isAnnouncementTextColor } from "./announcement-content"
import { ANNOUNCEMENT_BODY_MAX_LENGTH, ANNOUNCEMENT_IMAGE_MAX_BYTES, type AnnouncementDocument, type AnnouncementLocale } from "./demo-types"

const imageTypes = ["image/png", "image/jpeg", "image/webp"]
const extensions = [
  StarterKit.configure({
    blockquote: false, code: false, codeBlock: false, heading: { levels: [2] }, horizontalRule: false, strike: false,
    link: { openOnClick: false, autolink: false, linkOnPaste: false, isAllowedUri: (url) => Boolean(announcementLink(url)) },
  }),
  TextStyle,
  Color.extend({
    addGlobalAttributes() {
      return [{
        types: this.options.types,
        attributes: {
          color: {
            default: null,
            parseHTML: (element: HTMLElement) => {
              const color = element.style.color
              return isAnnouncementTextColor(color) ? color : null
            },
            renderHTML: ({ color }) => isAnnouncementTextColor(color) ? { style: `color: ${color}` } : {},
          },
        },
      }]
    },
  }),
  // Keep incoming clipboard images out of the document. The upload control checks the file first.
  Image.extend({ parseHTML: () => [] }),
]

export function AnnouncementRichTextEditor({ initial, language, autoFocus, onChange, onReading }: {
  initial: AnnouncementDocument
  language: AnnouncementLocale
  autoFocus?: boolean
  onChange: (document: AnnouncementDocument) => void
  onReading: (reading: boolean) => void
}) {
  const id = useId()
  const upload = useRef<HTMLInputElement>(null)
  const replaceUpload = useRef(false)
  const restoreEditorFocus = useRef(false)
  const [imageError, setImageError] = useState("")
  const [reading, setReading] = useState(false)
  const [linkOpen, setLinkOpen] = useState(false)
  const [linkValue, setLinkValue] = useState("")
  const [linkError, setLinkError] = useState("")
  const editor = useEditor({
    immediatelyRender: false,
    autofocus: autoFocus,
    extensions,
    enableInputRules: false,
    content: initial,
    editorProps: {
      attributes: {
        role: "textbox",
        "aria-multiline": "true",
        "aria-label": "消息内容",
        "aria-describedby": id,
        lang: language,
        class: "min-h-[350px] px-3 py-2 text-sm leading-relaxed wrap-anywhere outline-none focus-visible:ring-1 focus-visible:ring-ring [&_p]:min-h-lh [&_h2]:text-base [&_h2]:font-semibold [&_a]:text-(--announcement-blue) [&_a]:underline [&_ul]:list-disc [&_ol]:list-decimal [&_ul]:ps-5 [&_ol]:ps-5 [&_img]:my-2 [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-md [&_.ProseMirror-selectednode]:outline-2 [&_.ProseMirror-selectednode]:outline-ring",
      },
    },
    onUpdate: ({ editor }) => onChange(editor.getJSON() as AnnouncementDocument),
  })
  const active = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor?.isActive("bold") ?? false,
      italic: editor?.isActive("italic") ?? false,
      underline: editor?.isActive("underline") ?? false,
      heading: editor?.isActive("heading", { level: 2 }) ?? false,
      bullet: editor?.isActive("bulletList") ?? false,
      ordered: editor?.isActive("orderedList") ?? false,
      color: editor?.getAttributes("textStyle").color as string | undefined,
      linked: editor?.isActive("link") ?? false,
      image: editor?.state.selection instanceof NodeSelection && editor.state.selection.node.type.name === "image",
    }),
  })

  async function insertImage(file: File, replace: boolean) {
    if (!editor || reading) return
    const selection = editor.state.selection
    const image = replace && selection instanceof NodeSelection && selection.node.type.name === "image" ? selection.node : null
    if (replace && !image) return
    if (!imageTypes.includes(file.type) || file.size > ANNOUNCEMENT_IMAGE_MAX_BYTES) {
      setImageError("请选择不超过 2 MB 的 PNG、JPEG 或 WebP 图片。")
      return
    }
    setImageError("")
    setReading(true)
    onReading(true)
    try {
      const src = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(reader.error)
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(file)
      })
      if (editor.isDestroyed) return
      const current = editor.state.selection
      if (image && !selection.eq(current)) {
        setImageError("请重新选中要替换的图片。")
        return
      }
      const command = editor.chain().focus()
      if (image) command.updateAttributes("image", { src }).run()
      else if (current instanceof NodeSelection && current.node.type.name === "image") {
        command.insertContentAt(current.to, { type: "image", attrs: { src } }).run()
      } else {
        command.setImage({ src }).run()
      }
    } catch {
      setImageError("无法读取图片，请重新选择。")
    } finally {
      setReading(false)
      onReading(false)
    }
  }

  function chooseImage(replace: boolean) {
    replaceUpload.current = replace
    upload.current?.click()
  }

  function finishLink(remove = false) {
    if (!editor) return
    const command = editor.chain().extendMarkRange("link")
    const href = announcementLink(linkValue)
    if (remove) command.unsetLink().run()
    else if (!href) {
      setLinkError("请输入有效的 HTTP 或 HTTPS 链接。")
      return
    } else if (editor.state.selection.empty && !editor.isActive("link")) {
      command.insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] }).run()
    } else command.setLink({ href }).run()
    restoreEditorFocus.current = true
    setLinkOpen(false)
  }

  const formatting = [
    { label: "正文小标题", Icon: HeadingIcon, pressed: active?.heading, apply: () => editor?.chain().focus().toggleHeading({ level: 2 }).run() },
    { label: "加粗", Icon: BoldIcon, pressed: active?.bold, apply: () => editor?.chain().focus().toggleBold().run() },
    { label: "斜体", Icon: ItalicIcon, pressed: active?.italic, apply: () => editor?.chain().focus().toggleItalic().run() },
    { label: "下划线", Icon: UnderlineIcon, pressed: active?.underline, apply: () => editor?.chain().focus().toggleUnderline().run() },
  ]
  const lists = [
    { label: "项目列表", Icon: ListIcon, pressed: active?.bullet, apply: () => editor?.chain().focus().toggleBulletList().run() },
    { label: "编号列表", Icon: ListOrderedIcon, pressed: active?.ordered, apply: () => editor?.chain().focus().toggleOrderedList().run() },
  ]
  const renderFormatting = ({ label, Icon, pressed, apply }: typeof formatting[number]) =>
    <Button key={label} type="button" size="sm" variant={pressed ? "secondary" : "ghost"} aria-pressed={pressed ?? false}
      disabled={!editor} onClick={apply}><Icon data-icon="inline-start" />{label}</Button>

  return <div className="flex flex-col gap-2">
    <div className="overflow-hidden rounded-md border border-input">
      <div role="group" aria-label="正文格式" className="flex flex-wrap gap-1 border-b bg-muted/30 p-1" onMouseDown={(event) => event.preventDefault()}>
        {formatting.map(renderFormatting)}
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button type="button" size="sm" variant="ghost" disabled={!editor} aria-label="文字颜色">
              <PaletteIcon data-icon="inline-start" style={{ color: active?.color }} />文字颜色<ChevronDownIcon data-icon="inline-end" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" onCloseAutoFocus={(event) => {
            if (!restoreEditorFocus.current) return
            event.preventDefault()
            restoreEditorFocus.current = false
            editor?.commands.focus()
          }}>
            <DropdownMenuRadioGroup aria-label="文字颜色" value={active?.color ?? ""} onValueChange={(value) => {
              if (!editor) return
              if (isAnnouncementTextColor(value)) editor.commands.setColor(value)
              else editor.commands.unsetColor()
              restoreEditorFocus.current = true
            }}>
              {announcementTextColors.map(({ name, value }) => <DropdownMenuRadioItem key={name} value={value ?? ""}>
                <span aria-hidden="true" className="size-3 rounded-full bg-foreground" style={value ? { backgroundColor: value } : undefined} />{name}
              </DropdownMenuRadioItem>)}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        {lists.map(renderFormatting)}
        <Popover open={linkOpen} onOpenChange={(open) => {
          if (open) {
            setLinkValue(editor?.getAttributes("link").href ?? "")
            setLinkError("")
          }
          setLinkOpen(open)
        }}>
          <PopoverTrigger asChild>
            <Button type="button" size="sm" variant={active?.linked ? "secondary" : "ghost"} disabled={!editor}>
              <LinkIcon data-icon="inline-start" />链接
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" onMouseDown={(event) => event.stopPropagation()} onCloseAutoFocus={(event) => {
            if (!restoreEditorFocus.current) return
            event.preventDefault()
            restoreEditorFocus.current = false
            editor?.commands.focus()
          }}>
            <Field data-invalid={Boolean(linkError)}>
              <FieldLabel htmlFor={id + "-link"}>链接地址</FieldLabel>
              <Input id={id + "-link"} type="url" value={linkValue} placeholder="https://…" aria-invalid={Boolean(linkError)}
                onChange={(event) => { setLinkValue(event.target.value); setLinkError("") }}
                onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); finishLink() } }} />
              {linkError && <FieldError>{linkError}</FieldError>}
            </Field>
            <div className="flex justify-end gap-2">
              {active?.linked && <Button type="button" size="sm" variant="outline" onClick={() => finishLink(true)}>移除链接</Button>}
              <Button type="button" size="sm" disabled={!linkValue.trim()} onClick={() => finishLink()}>应用链接</Button>
            </div>
          </PopoverContent>
        </Popover>
        <Button type="button" size="sm" variant="ghost" disabled={!editor || reading} onClick={() => chooseImage(false)}>
          <ImagePlusIcon data-icon="inline-start" />{reading ? "读取中…" : "插入图片"}
        </Button>
        {active?.image && <>
          <Button type="button" size="sm" variant="ghost" disabled={reading} onClick={() => chooseImage(true)}>
            <ReplaceIcon data-icon="inline-start" />替换图片
          </Button>
          <Button type="button" size="sm" variant="ghost" disabled={reading} onClick={() => {
            editor?.chain().focus().deleteSelection().run()
            setImageError("")
          }}><Trash2Icon data-icon="inline-start" />删除图片</Button>
        </>}
        <Button type="button" size="sm" variant="ghost" disabled={!editor} onClick={() => editor?.chain().focus().unsetAllMarks().clearNodes().run()}>
          <EraserIcon data-icon="inline-start" />清除格式
        </Button>
      </div>
      <Input ref={upload} type="file" accept={imageTypes.join(",")} tabIndex={-1} aria-label="选择消息配图" className="hidden" onChange={(event) => {
        const file = event.target.files?.[0]
        if (file) void insertImage(file, replaceUpload.current)
        event.target.value = ""
      }} />
      <EditorContent editor={editor} />
    </div>
    <FieldDescription id={id}>正文最多 {ANNOUNCEMENT_BODY_MAX_LENGTH} 字符。支持 PNG、JPEG、WebP，单张不超过 2 MB。</FieldDescription>
    {imageError && <FieldError>{imageError}</FieldError>}
  </div>
}
