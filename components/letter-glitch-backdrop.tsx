import LetterGlitch from "@/components/LetterGlitch";

const THEME_GLITCH_COLORS = ["#FAB283", "#FFC49E", "#E49B70", "#9D7CD8"];

export function LetterGlitchBackdrop({ className = "" }: Readonly<{ className?: string }>) {
  return (
    <div aria-hidden="true" className={`pointer-events-none fixed inset-0 -z-10 ${className}`}>
      <LetterGlitch
        baseColor="#EEEEEE"
        baseOpacity={0.1}
        centerFade={0.45}
        clickEffect="tear"
        edgeFade={0.12}
        flow={0.5}
        fontSize={14}
        glitchAmount={0.5}
        glitchColors={THEME_GLITCH_COLORS}
        speed={0.7}
      />
    </div>
  );
}
