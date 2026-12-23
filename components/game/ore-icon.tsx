import { ORE_BY_ID, type OreId } from "@/lib/game/config";
import { cn } from "@/lib/utils";

type OreIconSize = "xs" | "sm" | "md" | "lg";

const SIZE_CLASS: Record<OreIconSize, string> = {
  xs: "size-5 rounded-md",
  lg: "size-14 rounded-2xl",
  md: "size-11 rounded-xl",
  sm: "size-8 rounded-lg",
};

const SHAPE = {
  fill: "currentColor",
  fillOpacity: 0.16,
  stroke: "currentColor",
  strokeLinejoin: "round" as const,
  strokeWidth: 1.8,
};

function OreGlyph({ oreId }: { oreId: OreId }) {
  switch (oreId) {
    case "iron":
      return (
        <>
          <path {...SHAPE} d="M8 29 14 18h20l6 11-4 9H12z" />
          <path d="M14 18l6 11h8l6-11M20 29l2 9 2-9" fill="none" opacity="0.7" stroke="currentColor" strokeWidth="1.3" />
        </>
      );
    case "copper":
      return (
        <>
          <path {...SHAPE} d="M24 7l13 8v16l-13 10-13-10V15z" />
          <path d="M11 15l13 7 13-7M24 22v19" fill="none" opacity="0.65" stroke="currentColor" strokeWidth="1.2" />
        </>
      );
    case "silver":
      return (
        <>
          <path {...SHAPE} d="M24 8l14 16-14 16L10 24z" />
          <path d="M10 24h28M24 8v32" fill="none" opacity="0.55" stroke="currentColor" strokeWidth="1.1" />
        </>
      );
    case "gold":
      return (
        <>
          <path {...SHAPE} d="M11 30h9l3-8h2l3 8h9l-4 9H15z" />
          <circle cx="24" cy="14" fill="currentColor" opacity="0.55" r="3" />
        </>
      );
    case "obsidian":
      return (
        <>
          <path {...SHAPE} d="M25 6l11 12-5 8 3 10-10 6-11-7 4-10-5-8z" />
          <path d="M25 6l1 15 10 5M16 25l10-4 8 4M12 40l14-13 8 9" fill="none" opacity="0.55" stroke="currentColor" strokeWidth="1.1" />
        </>
      );
    case "diamond":
      return (
        <>
          <path {...SHAPE} d="M14 13h20l6 8-16 20L8 21z" />
          <path d="M8 21h32M18 13l-4 8 10 20 10-20-4-8M14 21l10-8 10 8" fill="none" opacity="0.65" stroke="currentColor" strokeWidth="1.1" />
        </>
      );
    case "quartz":
      return (
        <>
          <path {...SHAPE} d="M24 6l10 11-3 9 4 9-11 7-11-7 4-9-3-9z" />
          <path d="M24 6l-1 20 1 16M13 26l11-1 11 1" fill="none" opacity="0.6" stroke="currentColor" strokeWidth="1.1" />
        </>
      );
    default:
      return null;
  }
}

export function OreIcon({
  className,
  oreId,
  size = "md",
}: Readonly<{ className?: string; oreId: OreId; size?: OreIconSize }>) {
  const ore = ORE_BY_ID[oreId];
  return (
    <span
      aria-hidden="true"
      className={cn("inline-grid shrink-0 place-items-center border", SIZE_CLASS[size], className)}
      style={{ backgroundColor: `${ore.color}14`, borderColor: `${ore.color}33`, color: ore.color }}
    >
      <svg className="h-[64%] w-[64%]" fill="none" viewBox="0 0 48 48">
        <OreGlyph oreId={oreId} />
      </svg>
    </span>
  );
}
