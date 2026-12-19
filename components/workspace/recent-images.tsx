"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, ImageIcon } from "lucide-react";

type RecentImage = { id: string; name: string; url: string };
type RecentImagesState =
  | { status: "loading" }
  | { status: "error" }
  | { status: "ready"; images: RecentImage[] };

const RECENT_IMAGE_LIMIT = 6;

export function RecentImages() {
  const [state, setState] = useState<RecentImagesState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    async function loadRecentImages() {
      try {
        const response = await fetch(`/api/images?limit=${RECENT_IMAGE_LIMIT}`, { cache: "no-store", signal: controller.signal });
        const data = await response.json().catch(() => ({})) as { images?: RecentImage[]; error?: string };
        if (!response.ok || !Array.isArray(data.images)) throw new Error(data.error ?? "无法加载最近图片");
        if (cancelled) return;
        setState({ status: "ready", images: data.images });
      } catch {
        if (cancelled || controller.signal.aborted) return;
        setState({ status: "error" });
      }
    }
    void loadRecentImages();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  return (
    <section aria-labelledby="overview-recent-images-heading">
      <div className="mb-3 flex items-center justify-between gap-4">
        <h2 className="m-0 text-base font-semibold text-text-primary" id="overview-recent-images-heading">最近图片</h2>
        <Link className="inline-flex items-center gap-1 text-xs text-text-link hover:underline" href="/images">
          查看全部
          <ArrowRight aria-hidden="true" className="size-3" />
        </Link>
      </div>
      {state.status === "loading" ? (
        <div aria-label="正在加载最近图片" className="grid grid-cols-6 gap-2" role="status">
          {Array.from({ length: RECENT_IMAGE_LIMIT }, (_, index) => (
            <span className="aspect-square animate-pulse rounded-[10px] border border-border-subtle bg-surface/60" key={index} />
          ))}
        </div>
      ) : state.status === "error" ? (
        <div className="grid min-h-[110px] place-items-center rounded-lg border border-dashed border-border-default bg-surface/40 p-5 text-center text-[12.5px] text-text-secondary">
          最近图片暂时无法加载
        </div>
      ) : state.images.length === 0 ? (
        <div className="grid min-h-[130px] place-items-center rounded-lg border border-dashed border-border-default bg-surface/40 p-5 text-center">
          <div>
            <span aria-hidden="true" className="mx-auto mb-2 grid size-9 place-items-center rounded-lg bg-file-image/10 text-file-image">
              <ImageIcon className="size-4" />
            </span>
            <p className="m-0 text-sm font-semibold text-text-primary">还没有图片</p>
            <p className="mx-auto mt-1 mb-0 max-w-[280px] text-[12.5px] leading-relaxed text-text-secondary">
              在图片库上传图片后，最近图片会显示在这里。
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-6 gap-2">
          {state.images.map((image) => (
            <Link
              aria-label={image.name}
              className="group relative block aspect-square overflow-hidden rounded-[10px] border border-white/10 bg-surface shadow-[0_4px_14px_rgba(0,0,0,0.22)] transition-[transform,border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-[0_8px_22px_rgba(0,0,0,0.45),0_0_0_3px_rgba(250,178,131,0.1)] focus-visible:-translate-y-0.5 focus-visible:border-primary/50"
              href={`/images?image=${encodeURIComponent(image.id)}`}
              key={image.id}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img alt={image.name} className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.06] group-focus-visible:scale-[1.06]" decoding="async" loading="lazy" src={image.url} />
              <span
                className="pointer-events-none absolute inset-x-0 bottom-0 overflow-hidden text-ellipsis whitespace-nowrap px-1.5 pt-3 pb-1 text-[8.5px] leading-tight text-white opacity-0 translate-y-[3px] transition-[opacity,transform] duration-200 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100"
                style={{ background: "linear-gradient(180deg, transparent, rgba(0, 0, 0, 0.78))" }}
              >
                {image.name}
              </span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}