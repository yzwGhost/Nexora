import { ImageIcon } from "lucide-react";

export function ImagesView() {
  return (
    <section aria-label="图片库" className="flex min-h-[calc(100vh-78px)] flex-col items-center justify-center rounded-xl border border-border-default bg-surface px-6 py-16 text-center">
      <span aria-hidden="true" className="mb-4 grid size-12 place-items-center rounded-xl bg-file-image/10 text-file-image">
        <ImageIcon className="size-6" />
      </span>
      <h1 className="m-0 text-lg font-semibold text-text-primary">图片库</h1>
      <p className="mt-2 mb-0 max-w-[340px] text-sm leading-relaxed text-text-secondary">图片库正在规划中，后续会在这里集中展示与管理图片文件。</p>
    </section>
  );
}
