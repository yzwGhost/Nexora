import Image from "next/image";
import docxIcon from "@/assets/png/docx.png";
import imageIcon from "@/assets/png/image.png";
import markdownIcon from "@/assets/png/md.png";
import fileIcon from "@/assets/png/file.png";
import pdfIcon from "@/assets/png/pdf.png";

import { cn } from "@/lib/utils";

export type FileTypeIconKind = "docx" | "file" | "image" | "markdown" | "pdf";

const iconByKind: Record<FileTypeIconKind, typeof markdownIcon> = {
  docx: docxIcon,
  file: fileIcon,
  image: imageIcon,
  markdown: markdownIcon,
  pdf: pdfIcon,
};

const labelByKind: Record<FileTypeIconKind, string> = {
  docx: "Word 文档",
  file: "文件",
  image: "图片",
  markdown: "Markdown 文档",
  pdf: "PDF 文档",
};

export function FileTypeIcon({
  className,
  decorative = true,
  kind,
  size = 20,
}: {
  className?: string;
  decorative?: boolean;
  kind: FileTypeIconKind;
  size?: number;
}) {
  return (
    <Image
      alt={decorative ? "" : labelByKind[kind]}
      aria-hidden={decorative || undefined}
      className={cn("shrink-0 object-contain", className)}
      height={size}
      src={iconByKind[kind]}
      width={size}
    />
  );
}
