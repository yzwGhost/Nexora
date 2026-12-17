import GradientASCII from "@/components/GradientASCII";

const THEME_COLORS = ["#2B211B", "#B06C45", "#E49B70", "#FAB283", "#FFC49E", "#FEE9D7"];

export function GradientAsciiBackdrop({ className = "" }: Readonly<{ className?: string }>) {
  return (
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 -z-10 ${className}`}>
      <GradientASCII
        className="opacity-70"
        clickEffect="wave"
        colors={THEME_COLORS}
        density={0.8}
        cellSize={18}
        glow={0.22}
        grain={0.06}
        shape="horizon"
        speed={0.8}
      />
    </div>
  );
}
