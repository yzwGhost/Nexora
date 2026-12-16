"use client";

import { useEffect, useRef } from "react";

const AURA_STIFFNESS = 48;
const AURA_DAMPING = 11.2;
const TRAIL_STIFFNESS = 22;
const TRAIL_DAMPING = 7.4;

function hasVisibleBackground(element: Element) {
  const style = window.getComputedStyle(element);
  if (style.backgroundImage !== "none") return true;
  const color = style.backgroundColor;
  if (color === "transparent") return false;
  const channels = color.match(/^rgba?\((.+)\)$/)?.[1].split(/[,\s/]+/).filter(Boolean);
  if (!channels) return true;
  return channels.length < 4 || Number(channels[3]) > 0;
}

/** Only the visible page background should summon the cursor aura, not cards, controls, or panels. */
function isBackgroundTarget(target: EventTarget | null) {
  if (!(target instanceof Element)) return false;
  let element: Element | null = target;
  while (element && element !== document.body && element !== document.documentElement) {
    if (hasVisibleBackground(element)) return false;
    element = element.parentElement;
  }
  return true;
}

export function AmbientBackground() {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;

    const finePointerQuery = window.matchMedia("(pointer: fine)");
    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const aura = root.querySelector<HTMLElement>(".ambient-aura");
    const trail = root.querySelector<HTMLElement>(".ambient-aura-trail");
    const rippleLayer = root.querySelector<HTMLElement>(".ambient-ripples");
    if (!aura || !trail || !rippleLayer) return undefined;

    let enabled = false;
    let auraVisible = false;
    let frame = 0;
    let lastFrameTime = 0;
    let targetX = 0;
    let targetY = 0;
    let auraX = 0;
    let auraY = 0;
    let auraVelocityX = 0;
    let auraVelocityY = 0;
    let trailX = 0;
    let trailY = 0;
    let trailVelocityX = 0;
    let trailVelocityY = 0;
    let lastMoveTarget: EventTarget | null = null;
    let lastMoveWasBackground = false;

    const applyAuraPosition = () => {
      aura.style.transform = `translate3d(${auraX.toFixed(2)}px, ${auraY.toFixed(2)}px, 0)`;
      trail.style.transform = `translate3d(${trailX.toFixed(2)}px, ${trailY.toFixed(2)}px, 0)`;
    };

    const stopAuraFrame = () => {
      if (frame !== 0) window.cancelAnimationFrame(frame);
      frame = 0;
      lastFrameTime = 0;
    };

    const snapAuraToPointer = (x: number, y: number) => {
      stopAuraFrame();
      auraX = targetX = x;
      auraY = targetY = y;
      trailX = x;
      trailY = y;
      auraVelocityX = 0;
      auraVelocityY = 0;
      trailVelocityX = 0;
      trailVelocityY = 0;
      applyAuraPosition();
    };

    const tick = (time: number) => {
      const elapsed = lastFrameTime === 0 ? 16.67 : Math.min(34, Math.max(1, time - lastFrameTime));
      lastFrameTime = time;
      const delta = elapsed / 1000;

      auraVelocityX += ((targetX - auraX) * AURA_STIFFNESS - auraVelocityX * AURA_DAMPING) * delta;
      auraVelocityY += ((targetY - auraY) * AURA_STIFFNESS - auraVelocityY * AURA_DAMPING) * delta;
      auraX += auraVelocityX * delta;
      auraY += auraVelocityY * delta;

      // The slower afterglow keeps drifting toward the aura instead of snapping with it.
      trailVelocityX += ((auraX - trailX) * TRAIL_STIFFNESS - trailVelocityX * TRAIL_DAMPING) * delta;
      trailVelocityY += ((auraY - trailY) * TRAIL_STIFFNESS - trailVelocityY * TRAIL_DAMPING) * delta;
      trailX += trailVelocityX * delta;
      trailY += trailVelocityY * delta;

      const settled =
        Math.abs(targetX - auraX) < 0.08 &&
        Math.abs(targetY - auraY) < 0.08 &&
        Math.abs(auraVelocityX) < 0.08 &&
        Math.abs(auraVelocityY) < 0.08 &&
        Math.abs(auraX - trailX) < 0.08 &&
        Math.abs(auraY - trailY) < 0.08 &&
        Math.abs(trailVelocityX) < 0.08 &&
        Math.abs(trailVelocityY) < 0.08;

      if (settled) {
        auraX = trailX = targetX;
        auraY = trailY = targetY;
        auraVelocityX = 0;
        auraVelocityY = 0;
        trailVelocityX = 0;
        trailVelocityY = 0;
        applyAuraPosition();
        frame = 0;
        lastFrameTime = 0;
        return;
      }

      applyAuraPosition();
      frame = window.requestAnimationFrame(tick);
    };

    const hideAura = () => {
      if (!auraVisible) return;
      auraVisible = false;
      delete root.dataset.aura;
      stopAuraFrame();
    };

    const moveAuraTo = (x: number, y: number) => {
      if (!auraVisible) {
        auraVisible = true;
        root.dataset.aura = "on";
        snapAuraToPointer(x, y);
        return;
      }
      targetX = x;
      targetY = y;
      if (frame === 0) {
        lastFrameTime = 0;
        frame = window.requestAnimationFrame(tick);
      }
    };

    const addRipple = (x: number, y: number, delay: number) => {
      const ripple = document.createElement("span");
      ripple.className = "ambient-ripple";
      ripple.style.left = `${x}px`;
      ripple.style.top = `${y}px`;
      ripple.style.animationDelay = `${delay}ms`;
      const removeRipple = () => ripple.remove();
      ripple.addEventListener("animationend", removeRipple, { once: true });
      window.setTimeout(removeRipple, 1300);
      rippleLayer.append(ripple);
    };

    const isBackgroundMove = (target: EventTarget | null) => {
      if (target === lastMoveTarget) return lastMoveWasBackground;
      lastMoveTarget = target;
      lastMoveWasBackground = isBackgroundTarget(target);
      return lastMoveWasBackground;
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!enabled) return;
      if (!isBackgroundMove(event.target)) {
        hideAura();
        return;
      }
      moveAuraTo(event.clientX, event.clientY);
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (!enabled || !auraVisible || event.button !== 0 || event.pointerType === "touch") return;
      addRipple(event.clientX, event.clientY, 0);
      addRipple(event.clientX, event.clientY, 110);
    };

    const syncPausedState = () => {
      if (document.hidden) root.dataset.paused = "true";
      else delete root.dataset.paused;
    };

    const syncCapabilities = () => {
      const nextEnabled = finePointerQuery.matches && !reducedMotionQuery.matches;
      if (nextEnabled === enabled) return;
      enabled = nextEnabled;
      if (enabled) {
        root.dataset.pointer = "on";
        return;
      }
      delete root.dataset.pointer;
      hideAura();
      lastMoveTarget = null;
      lastMoveWasBackground = false;
      for (const ripple of rippleLayer.querySelectorAll(".ambient-ripple")) ripple.remove();
    };

    syncCapabilities();
    syncPausedState();

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("pointerdown", handlePointerDown, { passive: true });
    document.addEventListener("visibilitychange", syncPausedState);
    finePointerQuery.addEventListener("change", syncCapabilities);
    reducedMotionQuery.addEventListener("change", syncCapabilities);

    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("visibilitychange", syncPausedState);
      finePointerQuery.removeEventListener("change", syncCapabilities);
      reducedMotionQuery.removeEventListener("change", syncCapabilities);
      if (frame !== 0) window.cancelAnimationFrame(frame);
      delete root.dataset.pointer;
      delete root.dataset.aura;
      delete root.dataset.paused;
    };
  }, []);

  return (
    <div aria-hidden="true" className="ambient-background" ref={rootRef}>
      <div className="ambient-aurora ambient-aurora-1" />
      <div className="ambient-aurora ambient-aurora-2" />
      <div className="ambient-aurora ambient-aurora-3" />
      <div className="ambient-aurora ambient-aurora-4" />
      <div className="ambient-aura-trail" />
      <div className="ambient-aura">
        <div className="ambient-aura-field" />
        <div className="ambient-aura-glow" />
        <div className="ambient-aura-halo" />
      </div>
      <div className="ambient-ripples" />
    </div>
  );
}
