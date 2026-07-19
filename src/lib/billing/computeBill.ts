export interface BillingSettings {
  hourly_rate: number;
  min_minutes: number;
  increment_minutes: number;
  grace_minutes: number;
}

export interface OrderLine {
  unit_price: number;
  qty: number;
}

export interface Bill {
  billed_minutes: number;
  time_charge: number;
  food_total: number;
  total: number;
  /** Minutes that would be removed by waiving the last block (0 if already at the minimum). */
  waivable_minutes: number;
  /** Money removed if the last block is waived — computed with the same rounding as time_charge. */
  waive_amount: number;
}

/**
 * Mirrors the `checkout_session` SQL function exactly — used for the live
 * running-estimate on the dashboard/session screens. The database function
 * is the source of truth for the actual charged amount at checkout.
 *
 * Grace: time only rolls into the next block once elapsed passes
 * `boundary + grace_minutes`, so a customer who stops around the minimum but
 * checks out a minute or two later isn't billed a whole extra block.
 */
export function computeBill(
  startedAt: Date | string | number,
  endedAt: Date | string | number,
  order: OrderLine[],
  settings: BillingSettings
): Bill {
  const start = new Date(startedAt).getTime();
  const end = new Date(endedAt).getTime();
  const elapsedMinutes = Math.max(0, (end - start) / 60000);

  const chargeFor = (minutes: number) => Math.round((settings.hourly_rate * minutes) / 60);

  // Defensive: a stored/blank 0 would divide-by-zero into Infinity here. The
  // DB CHECK constraint (0005_hardening.sql) and updateSettings validation
  // should prevent this from ever being saved, but this keeps the live
  // estimate sane even against pre-migration or stale settings data.
  const incrementMinutes = Math.max(1, settings.increment_minutes || 1);
  const minMinutes = Math.max(0, settings.min_minutes || 0);

  const billed_minutes = Math.max(
    minMinutes,
    Math.ceil(Math.max(0, elapsedMinutes - settings.grace_minutes) / incrementMinutes) * incrementMinutes
  );
  const time_charge = chargeFor(billed_minutes);

  // Waiving drops exactly one block, never below the minimum (mirrors the SQL
  // `greatest(min, billed - increment)` clamp).
  const waivedTo = Math.max(minMinutes, billed_minutes - incrementMinutes);
  const waivable_minutes = billed_minutes - waivedTo;
  const waive_amount = time_charge - chargeFor(waivedTo);

  const food_total = order.reduce((sum, l) => sum + l.unit_price * l.qty, 0);

  return {
    billed_minutes,
    time_charge,
    food_total,
    total: time_charge + food_total,
    waivable_minutes,
    waive_amount,
  };
}
