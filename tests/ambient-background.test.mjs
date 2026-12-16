import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "..");
const readSource = (relativePath) => readFile(path.join(root, relativePath), "utf8");

test("mounts a hidden ambient background from the root layout", async () => {
  const layout = await readSource("app/layout.tsx");
  const component = await readSource("components/ambient-background.tsx");
  const css = await readSource("app/ambient.css");

  assert.match(layout, /import "\.\/ambient\.css"/);
  assert.match(layout, /<AmbientBackground \/>/);
  assert.match(component, /aria-hidden="true"/);
  assert.match(component, /className="ambient-background"/);
  assert.match(component, /ambient-aurora ambient-aurora-1/);
  assert.match(component, /ambient-aura-glow/);
  assert.match(component, /ambient-aura-field/);
  assert.match(css, /body\s*\{[^}]*isolation:\s*isolate/s);
  assert.match(css, /\.ambient-background\s*\{[^}]*z-index:\s*-1/s);
  assert.match(css, /\.ambient-background\s*\{[^}]*pointer-events:\s*none/s);
  assert.match(css, /\.ambient-aurora-1\s*\{[^}]*animation:\s*ambient-drift-1 52s/s);
  assert.match(css, /@keyframes ambient-drift-1/);
});

test("activates the cursor aura only for fine pointers without reduced motion", async () => {
  const component = await readSource("components/ambient-background.tsx");
  const css = await readSource("app/ambient.css");

  assert.match(component, /matchMedia\("\(pointer: fine\)"\)/);
  assert.match(component, /matchMedia\("\(prefers-reduced-motion: reduce\)"\)/);
  assert.match(component, /root\.dataset\.pointer = "on"/);
  assert.match(component, /pointermove/);
  assert.match(component, /pointerdown/);
  assert.match(component, /requestAnimationFrame\(tick\)/);
  assert.match(component, /document\.hidden/);
  assert.match(component, /visibilitychange/);
  assert.match(component, /querySelectorAll\("\.ambient-ripple"\)/);
  assert.match(css, /\.ambient-background\[data-paused="true"\]/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.ambient-aura,[\s\S]*\.ambient-ripple\s*\{[\s\S]*display:\s*none/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*animation:\s*none !important/);
  assert.match(component, /window\.removeEventListener\("pointermove", handlePointerMove\)/);
  assert.match(component, /window\.cancelAnimationFrame\(frame\)/);
});

test("shows the cursor aura only over the page background and softens its movement", async () => {
  const component = await readSource("components/ambient-background.tsx");
  const css = await readSource("app/ambient.css");

  assert.match(component, /function hasVisibleBackground\(element: Element\)/);
  assert.match(component, /getComputedStyle\(element\)/);
  assert.match(component, /style\.backgroundImage !== "none"/);
  assert.match(component, /style\.backgroundColor/);
  assert.match(component, /function isBackgroundTarget\(target: EventTarget \| null\)/);
  assert.match(component, /isBackgroundTarget\(target\)/);
  assert.match(component, /root\.dataset\.aura = "on"/);
  assert.match(component, /delete root\.dataset\.aura/);
  assert.match(component, /ambient-aura-trail/);
  assert.match(component, /const AURA_STIFFNESS = 48/);
  assert.match(component, /const AURA_DAMPING = 11\.2/);
  assert.match(component, /const TRAIL_STIFFNESS = 22/);
  assert.match(component, /auraVelocityX \+=/);
  assert.match(component, /trailVelocityX \+=/);
  assert.match(css, /\.ambient-background\[data-aura="on"\] \.ambient-aura,/);
  assert.match(css, /\.ambient-background\[data-aura="on"\] \.ambient-aura-trail/);
  assert.match(css, /@keyframes ambient-aura-glow-breathe/);
  assert.match(css, /@keyframes ambient-aura-field-breathe/);
  assert.match(css, /@keyframes ambient-aura-halo-breathe/);
  assert.match(css, /\.ambient-aurora,[\s\S]*\.ambient-aura-glow,[\s\S]*animation:\s*none !important/);
});
