import { describe, expect, it } from "vitest";
import { computeBill } from "./computeBill";

// grace_minutes: 0 keeps these strict-rounding tests asserting the pre-grace
// behaviour; the grace suite below exercises a non-zero buffer.
const settings = { hourly_rate: 6000, min_minutes: 30, increment_minutes: 10, grace_minutes: 0 };
const start = new Date("2026-01-01T10:00:00Z");
const minutesLater = (m: number) => new Date(start.getTime() + m * 60000);

describe("computeBill — time rounding", () => {
  it("charges the 30-min minimum for anything under 30 min", () => {
    expect(computeBill(start, minutesLater(5), [], settings).billed_minutes).toBe(30);
  });

  it("charges exactly the minimum at exactly 30 min", () => {
    expect(computeBill(start, minutesLater(30), [], settings).billed_minutes).toBe(30);
  });

  it("rounds 31 min up to the next 10-min block (40)", () => {
    expect(computeBill(start, minutesLater(31), [], settings).billed_minutes).toBe(40);
  });

  it("does not round up when already on a 10-min boundary (60)", () => {
    expect(computeBill(start, minutesLater(60), [], settings).billed_minutes).toBe(60);
  });

  it("rounds 61 min up to 70", () => {
    expect(computeBill(start, minutesLater(61), [], settings).billed_minutes).toBe(70);
  });
});

describe("computeBill — money", () => {
  it("computes time_charge from the hourly rate", () => {
    const bill = computeBill(start, minutesLater(30), [], settings);
    expect(bill.time_charge).toBe(3000); // 6000 * 30/60
  });

  it("sums food_total across order lines", () => {
    const bill = computeBill(start, minutesLater(30), [
      { unit_price: 1000, qty: 3 },
      { unit_price: 500, qty: 2 },
    ], settings);
    expect(bill.food_total).toBe(4000);
  });

  it("total is time_charge + food_total", () => {
    const bill = computeBill(start, minutesLater(70), [{ unit_price: 1500, qty: 2 }], settings);
    expect(bill.time_charge).toBe(7000); // 6000 * 70/60 = 7000
    expect(bill.food_total).toBe(3000);
    expect(bill.total).toBe(10000);
  });

  it("never bills negative time for a clock skew edge case", () => {
    const bill = computeBill(start, minutesLater(-5), [], settings);
    expect(bill.billed_minutes).toBe(30);
  });
});

describe("computeBill — grace buffer", () => {
  const graced = { ...settings, grace_minutes: 5 };
  const billedAt = (m: number) => computeBill(start, minutesLater(m), [], graced).billed_minutes;

  it("stays at the minimum for a small overrun within grace (32 -> 30)", () => {
    expect(billedAt(32)).toBe(30);
  });

  it("stays at the minimum right at the edge of grace (35 -> 30)", () => {
    expect(billedAt(35)).toBe(30);
  });

  it("rolls into the next block just past grace (35.5 -> 40)", () => {
    expect(billedAt(35.5)).toBe(40);
  });

  it("forgives grace at every boundary, not just the first (45 -> 40)", () => {
    expect(billedAt(45)).toBe(40);
  });

  it("rolls the second block just past its grace window (46 -> 50)", () => {
    expect(billedAt(46)).toBe(50);
  });

  it("grace_minutes: 0 matches the strict rounding (31 -> 40)", () => {
    expect(computeBill(start, minutesLater(31), [], settings).billed_minutes).toBe(40);
  });
});

describe("computeBill — waivable last block", () => {
  const graced = { ...settings, grace_minutes: 5 };

  it("exposes the waivable block and its amount when above the minimum", () => {
    // 35.5 min -> billed 40; waiving drops to 30.
    const bill = computeBill(start, minutesLater(35.5), [], graced);
    expect(bill.billed_minutes).toBe(40);
    expect(bill.waivable_minutes).toBe(10);
    expect(bill.waive_amount).toBe(1000); // 6000*40/60 - 6000*30/60 = 4000 - 3000
  });

  it("has nothing to waive when already at the minimum", () => {
    const bill = computeBill(start, minutesLater(32), [], graced);
    expect(bill.billed_minutes).toBe(30);
    expect(bill.waivable_minutes).toBe(0);
    expect(bill.waive_amount).toBe(0);
  });

  it("never lets a waive drop below the minimum", () => {
    // 45 min -> billed 40; waiving drops to 30 (min), not 30-and-below.
    const bill = computeBill(start, minutesLater(45), [], graced);
    expect(bill.billed_minutes - bill.waivable_minutes).toBe(30);
  });
});

describe("computeBill — defensive against a poison 0 setting", () => {
  // A blank/0 increment_minutes must never reach this function in practice
  // (validateSettingsInput + the DB CHECK constraint both reject it before
  // save), but this is the last line of defense against Infinity if it ever
  // does — e.g. stale settings saved before that validation existed.
  it("treats increment_minutes: 0 as 1, not a divide-by-zero Infinity", () => {
    const poison = { ...settings, increment_minutes: 0 };
    const bill = computeBill(start, minutesLater(5), [], poison);
    expect(Number.isFinite(bill.billed_minutes)).toBe(true);
    expect(Number.isFinite(bill.time_charge)).toBe(true);
  });

  it("still respects min_minutes when increment_minutes is 0", () => {
    const poison = { ...settings, increment_minutes: 0 };
    const bill = computeBill(start, minutesLater(5), [], poison);
    expect(bill.billed_minutes).toBe(30); // min_minutes still applies
  });
});
