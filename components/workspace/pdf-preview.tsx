"use client";

import { useEffect, useRef, useState } from "react";

type PdfPreviewProps = { url: string; onError: () => void };

export function PdfPreview({ url, onError }: PdfPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onErrorRef = useRef(onError);
  const [status, setStatus] = useState<"error" | "loading" | "ready">("loading");
  const [pageCount, setPageCount] = useState(0);

  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  useEffect(() => {
    let cancelled = false;
    let loadingTask: { destroy?: () => Promise<void> } | null = null;
    const renderTasks: Array<{ cancel?: () => void }> = [];
    const container = containerRef.current;
    if (container) container.replaceChildren();

    async function renderPdf() {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        const task = pdfjs.getDocument({ url });
        loadingTask = task;
        const pdf = await task.promise;
        if (cancelled) return;
        setPageCount(pdf.numPages);
        if (!container) return;
        container.replaceChildren();
        for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
          if (cancelled) break;
          const page = await pdf.getPage(pageNumber);
          if (cancelled) break;
          const viewport = page.getViewport({ scale: 1.5 });
          const canvas = document.createElement("canvas");
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.className = "pdf-page";
          canvas.setAttribute("aria-label", `PDF 第 ${pageNumber} 页`);
          canvas.setAttribute("role", "img");
          const context = canvas.getContext("2d");
          if (!context) throw new Error("Canvas context unavailable");
          const renderTask = page.render({ canvas, viewport });
          renderTasks.push(renderTask);
          await renderTask.promise;
          if (cancelled) break;
          container.appendChild(canvas);
        }
        if (!cancelled) setStatus("ready");
      } catch (error) {
        if (cancelled) return;
        if (error && typeof error === "object" && "name" in error && (error as { name?: string }).name === "RenderingCancelledException") return;
        setStatus("error");
        onErrorRef.current();
      }
    }

    void renderPdf();

    return () => {
      cancelled = true;
      for (const task of renderTasks) task.cancel?.();
      if (loadingTask?.destroy) void loadingTask.destroy();
      if (container) container.replaceChildren();
    };
  }, [url]);

  return (
    <div aria-label="PDF 预览" className="pdf-viewer" role="document">
      {status === "loading" ? <p className="preview-status" role="status">正在加载 PDF…</p> : null}
      {status === "error" ? <p className="preview-status error" role="alert">PDF 加载失败。</p> : null}
      <div className="pdf-pages" ref={containerRef} />
      {status === "ready" ? <p className="pdf-page-count">共 {pageCount} 页</p> : null}
    </div>
  );
}
