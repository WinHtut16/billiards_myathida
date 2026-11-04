import { describe, expect, it } from "vitest";
import { previewCorrection } from "./computeBill";
import { curveOf, priceFor, type SoldPricing } from "./pricing";

// A session sold at 6000/hr, 30-min minimum, 10-min blocks, 5-min grace.
const sold: SoldPricing = {
  points: curveOf([
    { durationMinutes: 30, rate: 3000 },
    { durationMinutes: 60, rate: 6000 },
  ]),
  minMinutes: 30,
  incrementMinutes: 10,
  graceMinutes: 5,
};

describe("previewCorrection — replays the session's own frozen prices", () => {
  it("prices at the rate card the session was sold at", () => {
    const preview = previewCorrection(60, sold, 0);
    expect(preview.billed_minutes).toBe(60);
    expect(preview.time_charge).toBe(6000);
  });

  it("an older, cheaper card stays cheaper even if today's prices are higher", () => {
    const oldCard: SoldPricing = { ...sold, points: curveOf([{ durationMinutes: 60, rate: 4500 }]) };
    expect(previewCorrection(60, oldCard, 0).time_charge).toBe(4500);
  });

  it("uses the session's own block rule, not today's", () => {
    const strict: SoldPricing = { ...sold, graceMinutes: 0 };
    expect(previewCorrection(32, sold, 0).billed_minutes).toBe(30);
    expect(previewCorrection(32, strict, 0).billed_minutes).toBe(40);
  });
});

describe("previewCorrection — block rounding", () => {
  it("stays at the minimum within grace (32 -> 30)", () => {
    expect(previewCorrection(32, sold, 0).billed_minutes).toBe(30);
  });

  it("rolls into the next block just past grace (36 -> 40)", () => {
    expect(previewCorrection(36, sold, 0).billed_minutes).toBe(40);
  });

  it("never bills below the minimum", () => {
    expect(previewCorrection(1, sold, 0).billed_minutes).toBe(30);
  });

  it("past the top duration: whole hours plus the rest", () => {
    const p = previewCorrection(88, sold, 0); // 90 billed
    expect(p.time_charge).toBe(priceFor(90, sold.points));
  });
});

describe("previewCorrection — food is untouched", () => {
  it("adds the food already on the session", () => {
    const preview = previewCorrection(60, sold, 2500);
    expect(preview.time_charge).toBe(6000);
    expect(preview.total).toBe(8500);
  });
});
