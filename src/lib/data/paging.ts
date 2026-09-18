/**
 * Page an unbounded Supabase select past PostgREST's default 1000-row cap.
 *
 * `.select()` without `.range()` is silently capped at 1000 rows by
 * PostgREST — past that, `getAllTimeSummary`/`getClosedSessions` used to
 * under-report revenue with no error, no warning, nothing. This loops
 * `.range()` in `pageSize` pages until a short page says there's no more.
 *
 * `buildPage` must apply a stable, unique-enough order (ties across a page
 * boundary can duplicate or skip rows), same shape as the paging already
 * done in `src/app/api/export/route.ts`.
 */
export async function fetchAllPages<T>(
  buildPage: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  opts?: {
    pageSize?: number;
    /**
     * Called when a page errors. Default: log and stop, returning whatever
     * was collected so far — matches this codebase's read-path convention of
     * degrading gracefully rather than crashing a page render. Pass one that
     * throws (as the export route does) when returning a silently-partial
     * result would be worse than failing the request outright.
     */
    onError?: (message: string, offset: number) => void;
  }
): Promise<T[]> {
  const pageSize = opts?.pageSize ?? 1000;
  const onError =
    opts?.onError ??
    ((message: string, offset: number) =>
      console.error("[billiards] fetchAllPages failed at offset", offset, ":", message));

  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await buildPage(from, from + pageSize - 1);
    if (error) {
      onError(error.message, from);
      break;
    }
    const page = data ?? [];
    rows.push(...page);
    if (page.length < pageSize) break;
  }
  return rows;
}
