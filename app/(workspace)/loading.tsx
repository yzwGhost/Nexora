import Image from "next/image";

export default function WorkspaceLoading() {
  return (
    <div aria-busy="true" className="grid min-h-[calc(100vh-56px)] place-items-center" role="status" aria-live="polite">
      <div className="flex flex-col items-center gap-3.5">
        <Image alt="" height={72} priority src="/brand/nexora-loader.svg" unoptimized width={72} />
        <span className="text-sm text-text-secondary">正在加载…</span>
      </div>
    </div>
  );
}
