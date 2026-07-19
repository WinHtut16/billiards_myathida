import { describe, expect, it } from "vitest";
import { bucketByDate, bucketByHour } from "./trend";

// Built with local Date components (not a fixed "Z" instant) so the
// construct → toISOString → re-parse → local-getter round trip is
// self-consistent regardless of the machine's timezone running the test.
const local = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).toISOString();

describe("bucketByDate", () => {
  it("buckets by day when the span is short, sorted ascending", () => {
    const sessions = [
      { paid_at: local(2026, 1, 2), total: 1000 },
      { paid_at: local(2026, 1, 1), total: 500 },
      { paid_at: local(2026, 1, 1), total: 250 },
    ];
    const buckets = bucketByDate(sessions, 7);
    expect(buckets).toHaveLength(2);
    expect(buckets[0].revenue).toBe(750); // Jan 1 combined
    expect(buckets[1].revenue).toBe(1000); // Jan 2
  });

  it("buckets by week when the span is medium (same week, different weekdays)", () => {
    // Monday Jan 5 2026 and Wednesday Jan 7 2026 fall in the same Mon-start week.
    const sessions = [
      { paid_at: local(2026, 1, 5), total: 100 },
      { paid_at: local(2026, 1, 7), total: 200 },
    ];
    const buckets = bucketByDate(sessions, 90);
    expect(buckets).toHaveLength(1);
    expect(buckets[0].revenue).toBe(300);
  });

  it("buckets by month when the span is long", () => {
    const sessions = [
      { paid_at: local(2026, 3, 1), total: 100 },
      { paid_at: local(2026, 3, 30), total: 50 },
      { paid_at: local(2026, 4, 1), total: 400 },
    ];
    const buckets = bucketByDate(sessions, 500);
    expect(buckets).toHaveLength(2);
    expect(buckets[0].revenue).toBe(150); // March
    expect(buckets[1].revenue).toBe(400); // April
  });

  it("ignores sessions with no paid_at", () => {
    const buckets = bucketByDate([{ paid_at: null, total: 999 }], 7);
    expect(buckets).toHaveLength(0);
  });
});

describe("bucketByHour", () => {
  it("returns 24 buckets, summing revenue into the right hour", () => {
    const sessions = [
      { started_at: local(2026, 1, 1, 19, 0), total: 1000 },
      { started_at: local(2026, 1, 2, 19, 30), total: 500 },
      { started_at: local(2026, 1, 1, 9, 0), total: 200 },
    ];
    const buckets = bucketByHour(sessions);
    expect(buckets).toHaveLength(24);
    expect(buckets[19].revenue).toBe(1500);
    expect(buckets[9].revenue).toBe(200);
    expect(buckets[0].revenue).toBe(0);
  });
});
