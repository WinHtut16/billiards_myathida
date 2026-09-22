import { describe, expect, it } from "vitest";
import { previewCorrection } from "./computeBill";

const settings = { hourly_rate: 6000, min_minutes: 30, increment_minutes: 10, grace_minutes: 5 };

describe("previewCorrection — uses the snapshot rate, not live settings", () => {
  it("prices at the rate the session was sold at, even if it differs from current settings", () => {
    const preview = previewCorrection(60, settings, 4500 /* rate at sale time */, 0);
    expect(preview.billed_minutes).toBe(60);
    expect(preview.time_charge).toBe(4500); // 4500 * 60/60, not 6000 * 60/60
  });

  it("a corrected total does not move just because current hourly_rate has since changed", () => {
    const soldAt = 6000;
    const before = previewCorrection(60, settings, soldAt, 0);
    const afterPriceChange = previewCorrection(60, { ...settings, hourly_rate: 9000 }, soldAt, 0);
    expect(afterPriceChange.time_charge).toBe(before.time_charge);
  });
});

describe("previewCorrection — block/grace/min still come from current settings", () => {
  it("stays at the minimum for a small overrun within grace (32 -> 30)", () => {
    expect(previewCorrection(32, settings, 6000, 0).billed_minutes).toBe(30);
  });

  it("rolls into the next block just past grace (36 -> 40)", () => {
    expect(previewCorrection(36, settings, 6000, 0).billed_minutes).toBe(40);
  });

  it("never bills below min_minutes", () => {
    expect(previewCorrection(1, settings, 6000, 0).billed_minutes).toBe(30);
  });
});

describe("previewCorrection — food is untouched", () => {
  it("adds the passed-in food total to the re-derived time charge", () => {
    const preview = previewCorrection(60, settings, 6000, 2500);
    expect(preview.time_charge).toBe(6000);
    expect(preview.total).toBe(8500);
  });

  it("a correction with 0 food total only reflects the time charge", () => {
    const preview = previewCorrection(30, settings, 6000, 0);
    expect(preview.total).toBe(preview.time_charge);
  });
});

describe("previewCorrection — second correction previews against the original rate", () => {
  it("caller passes session.rate_per_hour (the original snapshot), never today's settings.hourly_rate", () => {
    // Simulates: session was sold at 5000/hr, corrected once already, hall
    // rate is now 7000/hr. A second correction's preview must still use 5000.
    const originalRate = 5000;
    const preview = previewCorrection(45, settings, originalRate, 0);
    expect(preview.time_charge).toBe(chargeAt(originalRate, preview.billed_minutes));
    expect(preview.time_charge).not.toBe(chargeAt(7000, preview.billed_minutes));
  });
});

function chargeAt(rate: number, minutes: number) {
  return Math.round((rate * minutes) / 60);
}
