import Antigravity from "@/components/Antigravity";

const THEME_COLORS = ["#FAB283", "#FFC49E", "#E49B70", "#9D7CD8"];

export function AntigravityBackdrop({ className = "" }: Readonly<{ className?: string }>) {
  return (
    <div aria-hidden="true" className={`pointer-events-none fixed inset-0 -z-10 ${className}`}>
      <Antigravity
        autoAnimate
        className="opacity-60"
        colors={THEME_COLORS}
        count={1500}
        magnetRadius={9}
        particleSize={0.9}
        ringRadius={7}
      />
    </div>
  );
}
