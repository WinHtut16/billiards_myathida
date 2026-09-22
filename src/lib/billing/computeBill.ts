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
/**
 * The one billing rule, shared by computeBill and previewCorrection.
 * Mirrors billiards.bill_minutes (billiards-correct-session-migration.sql)
 * and, before it existed, the inlined arithmetic in checkout_session.
 */
export function billMinutes(elapsedMinutes: number, settings: BillingSettings): number {
  // Defensive: a stored/blank 0 would divide-by-zero into Infinity here. The
  // DB CHECK constraint (0005_hardening.sql) and updateSettings validation
  // should prevent this from ever being saved, but this keeps the live
  // estimate sane even against pre-migration or stale settings data.
  const incrementMinutes = Math.max(1, settings.increment_minutes || 1);
  const minMinutes = Math.max(0, settings.min_minutes || 0);

  return Math.max(
    minMinutes,
    Math.ceil(Math.max(0, elapsedMinutes - settings.grace_minutes) / incrementMinutes) * incrementMinutes
  );
}

export function chargeFor(minutes: number, hourlyRate: number): number {
  return Math.round((hourlyRate * minutes) / 60);
}

export function computeBill(
  startedAt: Date | string | number,
  endedAt: Date | string | number,
  order: OrderLine[],
  settings: BillingSettings
): Bill {
  const start = new Date(startedAt).getTime();
  const end = new Date(endedAt).getTime();
  const elapsedMinutes = Math.max(0, (end - start) / 60000);

  const minMinutes = Math.max(0, settings.min_minutes || 0);
  const incrementMinutes = Math.max(1, settings.increment_minutes || 1);

  const billed_minutes = billMinutes(elapsedMinutes, settings);
  const time_charge = chargeFor(billed_minutes, settings.hourly_rate);

  // Waiving drops exactly one block, never below the minimum (mirrors the SQL
  // `greatest(min, billed - increment)` clamp).
  const waivedTo = Math.max(minMinutes, billed_minutes - incrementMinutes);
  const waivable_minutes = billed_minutes - waivedTo;
  const waive_amount = time_charge - chargeFor(waivedTo, settings.hourly_rate);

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

export interface CorrectionPreview {
  billed_minutes: number;
  time_charge: number;
  total: number;
}

/**
 * Live preview for the "correct a closed session" form — mirrors
 * billiards.correct_session exactly: blocks/grace/min come from the current
 * settings (how the hall rounds today), but the rate is the session's own
 * snapshot (soldAtRatePerHour), not the live settings rate — a price change
 * since the customer paid must not move a bill they already agreed to.
 */
export function previewCorrection(
  minutes: number,
  settings: BillingSettings,
  soldAtRatePerHour: number,
  foodTotal: number
): CorrectionPreview {
  const billed_minutes = billMinutes(minutes, settings);
  const time_charge = chargeFor(billed_minutes, soldAtRatePerHour);
  return { billed_minutes, time_charge, total: time_charge + foodTotal };
}
