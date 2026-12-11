/**
 * A counter sale is a closed session with no table: drinks/snacks sold to
 * someone who is not playing (supabase/billiards-counter-sale-migration.sql).
 * `table_id === null` is the whole marker. Keep every "is this a counter
 * sale" check going through here so there is one definition.
 */
export function isCounterSale(s: { table_id: string | null }): boolean {
  return s.table_id === null;
}

/** Display name for a session row: the table's name, or the counter-sale label. */
export function sessionPlaceName(
  s: { table_id: string | null },
  tableName: Map<string, string>,
  counterLabel: string
): string {
  return s.table_id === null ? counterLabel : tableName.get(s.table_id) ?? "";
}
