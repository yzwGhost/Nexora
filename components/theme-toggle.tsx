"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";

type Theme = "dark" | "light";

const STORAGE_KEY = "nexora-theme";
const CHANGE_EVENT = "nexora-theme-change";

function readTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function applyTheme(next: Theme) {
  document.documentElement.classList.toggle("dark", next === "dark");
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Storage can be unavailable in private or restricted contexts.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function subscribe(callback: () => void) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

  const handleStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return;
    const next: Theme = event.newValue === "light" ? "light" : "dark";
    document.documentElement.classList.toggle("dark", next === "dark");
    callback();
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(CHANGE_EVENT, callback);

  return () => {
    observer.disconnect();
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(CHANGE_EVENT, callback);
  };
}

const getServerSnapshot = (): Theme => "dark";

export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, readTheme, getServerSnapshot);
  const isLight = theme === "light";

  function handleToggle() {
    applyTheme(readTheme() === "dark" ? "light" : "dark");
  }

  return (
    <button
      aria-checked={isLight}
      aria-label={isLight ? "关灯：切换到深色模式" : "开灯：切换到亮色模式"}
      className={`theme-toggle ${isLight ? "on" : "off"}`}
      data-theme-toggle
      onClick={handleToggle}
      role="switch"
      title={isLight ? "关灯" : "开灯"}
      type="button"
    >
      <span aria-hidden="true" className="lamp-track">
        <span className="lamp-knob">
          {isLight ? <Sun strokeWidth={2.2} /> : <Moon strokeWidth={2} />}
        </span>
      </span>
    </button>
  );
}
