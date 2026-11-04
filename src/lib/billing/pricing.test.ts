import { describe, expect, it } from "vitest";
import { computeBill, previewRecorded } from "./computeBill";
import { curveOf, formatElapsed, hourlyCurve, mapSoldPricing, mapTierRows, priceFor, tierRate } from "./pricing";

// Client-confirmed PS4 shape from the game shop: 30 = 2000, 60 = 3000.
const ps4 = curveOf([
  { durationMinutes: 30, rate: 2000 },
  { durationMinutes: 60, rate: 3000 },
]);

describe("tierRate — same curve as the game shop", () => {
  it("prices exactly at a configured point", () => {
    expect(tierRate(30, ps4)).toBeCloseTo(2000);
    expect(tierRate(60, ps4)).toBeCloseTo(3000);
  });

  it("draws a straight line between two points", () => {
    expect(tierRate(45, ps4)).toBeCloseTo(2500);
  });

  it("draws a straight line from 0 below the first point", () => {
    expect(tierRate(15, ps4)).toBeCloseTo(1000);
  });

  it("past the longest point: whole blocks of it plus the rest (90 = 60 + 30)", () => {
    expect(tierRate(90, ps4)).toBeCloseTo(5000);
  });

  it("two whole blocks, no rest (120 = 2 x 60)", () => {
    expect(tierRate(120, ps4)).toBeCloseTo(6000);
  });

  it("150 = 2 x 60 + 30", () => {
    expect(tierRate(150, ps4)).toBeCloseTo(8000);
  });

  it("an odd rest still interpolates (70 -> 3667)", () => {
    expect(priceFor(70, ps4)).toBe(3667);
  });

  it("an explicitly set longer duration wins over the computed fallback", () => {
    const withNinety = curveOf([
      { durationMinutes: 30, rate: 2500 },
      { durationMinutes: 60, rate: 5000 },
      { durationMinutes: 90, rate: 6500 },
    ]);
    expect(tierRate(90, withNinety)).toBeCloseTo(6500);
    expect(tierRate(120, withNinety)).toBeCloseTo(9000);
  });

  it("prices at 0 with nothing configured", () => {
    expect(tierRate(60, curveOf([]))).toBeCloseTo(0);
    expect(tierRate(60, [])).toBeCloseTo(0);
  });
});

describe("day one: the seeded rate card charges exactly what the old hourly rate did", () => {
  // The migration seeds 30 = half, 60 = full from app_settings.hourly_rate.
  for (const hourly of [5000, 6000, 4500]) {
    const seeded = curveOf([
      { durationMinutes: 30, rate: Math.round(hourly / 2) },
      { durationMinutes: 60, rate: hourly },
    ]);
    it(`hourly ${hourly}: every 10-min length up to 10 h matches`, () => {
      for (let m = 10; m <= 600; m += 10) {
        expect(priceFor(m, seeded)).toBe(Math.round((hourly * m) / 60));
      }
    });
  }
});

describe("computeBill with a rate card", () => {
  const settings = { hourly_rate: 3000, min_minutes: 30, increment_minutes: 10, grace_minutes: 5 };
  const start = new Date("2026-01-01T10:00:00Z");
  const later = (m: number) => new Date(start.getTime() + m * 60000);

  it("prices the billed minutes off the frozen points", () => {
    expect(computeBill(start, later(88), [], settings, ps4).time_charge).toBe(5000);
  });

  it("the waive amount is the difference of two curve prices", () => {
    const bill = computeBill(start, later(88), [], settings, ps4); // 90 billed
    expect(bill.waive_amount).toBe(5000 - priceFor(80, ps4));
  });

  it("falls back to the hourly line with no points", () => {
    expect(computeBill(start, later(60), [], settings).time_charge).toBe(3000);
    expect(computeBill(start, later(60), [], settings, []).time_charge).toBe(3000);
  });
});

describe("previewRecorded — typed-in sessions use the same rule as the timer", () => {
  const settings = { hourly_rate: 3000, min_minutes: 30, increment_minutes: 10, grace_minutes: 5 };
  it("45 typed in -> 40 billed (5 min grace)", () => {
    const p = previewRecorded(45, settings, ps4, 1500);
    expect(p.billed_minutes).toBe(40);
    expect(p.time_charge).toBe(priceFor(40, ps4));
    expect(p.total).toBe(p.time_charge + 1500);
  });
});

describe("mapping helpers", () => {
  it("mapSoldPricing converts snake_case and sorts points", () => {
    expect(
      mapSoldPricing({
        points: [
          { duration_minutes: 60, rate: 5000 },
          { duration_minutes: 0, rate: 0 },
        ],
        min_minutes: 30,
        increment_minutes: 10,
        grace_minutes: 5,
      }),
    ).toEqual({
      points: [
        { durationMinutes: 0, rate: 0 },
        { durationMinutes: 60, rate: 5000 },
      ],
      minMinutes: 30,
      incrementMinutes: 10,
      graceMinutes: 5,
    });
  });

  it("mapSoldPricing returns null for a missing snapshot", () => {
    expect(mapSoldPricing(null)).toBeNull();
  });

  it("mapTierRows turns numeric strings into numbers", () => {
    expect(mapTierRows([{ duration_minutes: 60, rate: "5000" }, { duration_minutes: 30, rate: 2500 }])).toEqual([
      { durationMinutes: 30, rate: 2500 },
      { durationMinutes: 60, rate: 5000 },
    ]);
  });

  it("hourlyCurve is a line through (60, rate)", () => {
    expect(priceFor(30, hourlyCurve(5000))).toBe(2500);
  });
});

describe("formatElapsed", () => {
  it("mm:ss under an hour", () => {
    expect(formatElapsed(5.5)).toBe("05:30");
  });
  it("h:mm:ss past an hour", () => {
    expect(formatElapsed(61)).toBe("1:01:00");
  });
});
