import { describe, expect, it } from "vitest";
import { computeBill } from "./computeBill";

const settings = { hourly_rate: 6000, min_minutes: 30, increment_minutes: 10 };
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
