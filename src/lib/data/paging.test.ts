import { describe, expect, it, vi } from "vitest";
import { fetchAllPages } from "./paging";

describe("fetchAllPages", () => {
  it("pages past a 1000-row cap and returns every row, in order", async () => {
    const total = 2345;
    const all = Array.from({ length: total }, (_, i) => ({ id: i }));

    const calls: { from: number; to: number }[] = [];
    const rows = await fetchAllPages<{ id: number }>((from, to) => {
      calls.push({ from, to });
      return Promise.resolve({ data: all.slice(from, to + 1), error: null });
    });

    expect(rows).toHaveLength(total);
    expect(rows.map((r) => r.id)).toEqual(all.map((r) => r.id));
    // 1000 + 1000 + 345: two full pages, then a short page that stops the loop.
    expect(calls).toEqual([
      { from: 0, to: 999 },
      { from: 1000, to: 1999 },
      { from: 2000, to: 2999 },
    ]);
  });

  it("stops after a single short page (no extra request once a page comes back < pageSize)", async () => {
    const rows = await fetchAllPages<{ id: number }>(() =>
      Promise.resolve({ data: [{ id: 1 }, { id: 2 }], error: null })
    );
    expect(rows).toEqual([{ id: 1 }, { id: 2 }]);
  });

  it("treats a null data page the same as empty, without looping forever", async () => {
    const rows = await fetchAllPages<{ id: number }>(() => Promise.resolve({ data: null, error: null }));
    expect(rows).toEqual([]);
  });

  it("on error, logs and returns whatever was collected before the failing page — degrades, does not throw", async () => {
    const warn = vi.spyOn(console, "error").mockImplementation(() => {});
    const firstPage = Array.from({ length: 1000 }, (_, i) => ({ id: i }));

    const rows = await fetchAllPages<{ id: number }>((from) => {
      if (from === 0) return Promise.resolve({ data: firstPage, error: null });
      return Promise.resolve({ data: null, error: { message: "connection reset" } });
    });

    expect(rows).toHaveLength(1000);
    expect(warn).toHaveBeenCalledWith(
      "[billiards] fetchAllPages failed at offset",
      1000,
      ":",
      "connection reset"
    );
    warn.mockRestore();
  });

  it("a custom onError can throw instead, for callers where a silently-partial result is worse than failing", async () => {
    await expect(
      fetchAllPages<{ id: number }>(
        () => Promise.resolve({ data: null, error: { message: "boom" } }),
        { onError: (message) => { throw new Error(`sessions: ${message}`); } }
      )
    ).rejects.toThrow("sessions: boom");
  });

  it("respects a custom pageSize", async () => {
    const all = Array.from({ length: 25 }, (_, i) => ({ id: i }));
    const calls: { from: number; to: number }[] = [];

    const rows = await fetchAllPages<{ id: number }>(
      (from, to) => {
        calls.push({ from, to });
        return Promise.resolve({ data: all.slice(from, to + 1), error: null });
      },
      { pageSize: 10 }
    );

    expect(rows).toHaveLength(25);
    expect(calls).toEqual([
      { from: 0, to: 9 },
      { from: 10, to: 19 },
      { from: 20, to: 29 },
    ]);
  });
});
