import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

const formatModuleUrl = pathToFileURL(path.resolve(import.meta.dirname, "..", "lib", "usage", "format.ts")).href;
const { formatStorageBytes, formatStoragePercent, getStorageUsageLevel } = await import(formatModuleUrl);

test("formats byte amounts and percentages for the account-menu storage meter", () => {
  assert.equal(formatStorageBytes(0), "0 B");
  assert.equal(formatStorageBytes(999), "999 B");
  assert.equal(formatStorageBytes(1000), "1 KB");
  assert.equal(formatStorageBytes(19_255_050), "19.3 MB");
  assert.equal(formatStorageBytes(900_000_000), "900 MB");
  assert.equal(formatStorageBytes(9_000_000_000), "9 GB");
  assert.equal(formatStorageBytes(15_000_000_000), "15 GB");
  assert.equal(formatStorageBytes(-10), "0 B");
  assert.equal(formatStorageBytes(Number.NaN), "0 B");

  assert.equal(formatStoragePercent(0), "0%");
  assert.equal(formatStoragePercent(0.2139), "0.21%");
  assert.equal(formatStoragePercent(3.1415), "3.1%");
  assert.equal(formatStoragePercent(12.345), "12%");
  assert.equal(formatStoragePercent(100), "100%");
});

test("maps storage usage to the documented warning thresholds", () => {
  assert.equal(getStorageUsageLevel(0), "normal");
  assert.equal(getStorageUsageLevel(69.99), "normal");
  assert.equal(getStorageUsageLevel(70), "warning");
  assert.equal(getStorageUsageLevel(79.99), "warning");
  assert.equal(getStorageUsageLevel(80), "high");
  assert.equal(getStorageUsageLevel(89.99), "high");
  assert.equal(getStorageUsageLevel(90), "critical");
  assert.equal(getStorageUsageLevel(99.99), "critical");
  assert.equal(getStorageUsageLevel(100), "full");
  assert.equal(getStorageUsageLevel(120), "full");
});
