export type StorageUsageLevel = "normal" | "warning" | "high" | "critical" | "full";

const STORAGE_UNITS = ["KB", "MB", "GB", "TB"] as const;

export function formatStorageBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1000) return `${Math.round(bytes)} B`;

  let scaled = bytes / 1000;
  let unitIndex = 0;
  while (scaled >= 1000 && unitIndex < STORAGE_UNITS.length - 1) {
    scaled /= 1000;
    unitIndex += 1;
  }

  const digits = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
  let text = scaled.toFixed(digits);
  if (text.includes(".")) text = text.replace(/\.?0+$/, "");
  return `${text} ${STORAGE_UNITS[unitIndex]}`;
}

export function formatStoragePercent(percent: number): string {
  if (!Number.isFinite(percent) || percent <= 0) return "0%";
  if (percent < 1) return `${percent.toFixed(2)}%`;
  if (percent < 10) return `${percent.toFixed(1)}%`;
  return `${Math.round(percent)}%`;
}

export function getStorageUsageLevel(percent: number): StorageUsageLevel {
  if (percent >= 100) return "full";
  if (percent >= 90) return "critical";
  if (percent >= 80) return "high";
  if (percent >= 70) return "warning";
  return "normal";
}
