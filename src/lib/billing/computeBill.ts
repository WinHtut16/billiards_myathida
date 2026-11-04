import { hourlyCurve, priceFor, type PricingPoint, type SoldPricing } from "./pricing";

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
 * The one billing rule. Mirrors billiards.bill_minutes:
 *   billed = max(min, ceil(max(0, elapsed - grace) / increment) * increment)
 */
export function billMinutes(elapsedMinutes: number, settings: BillingSettings): number {
  // A stored 0 would divide into Infinity; the DB CHECK prevents it, this
  // keeps the live estimate sane anyway.
  const incrementMinutes = Math.max(1, settings.increment_minutes || 1);
  const minMinutes = Math.max(0, settings.min_minutes || 0);

  return Math.max(
    minMinutes,
    Math.ceil(Math.max(0, elapsedMinutes - settings.grace_minutes) / incrementMinutes) * incrementMinutes
  );
}

/**
 * The running estimate on the dashboard and session screens. Mirrors
 * billiards.checkout_session: billed minutes from the live block rule, price
 * from `points` — the session's frozen rate card (sold_pricing.points). With
 * no points, falls back to a straight line through settings.hourly_rate.
 */
export function computeBill(
  startedAt: Date | string | number,
  endedAt: Date | string | number,
  order: OrderLine[],
  settings: BillingSettings,
  points?: PricingPoint[] | null
): Bill {
  const start = new Date(startedAt).getTime();
  const end = new Date(endedAt).getTime();
  const elapsedMinutes = Math.max(0, (end - start) / 60000);
  const curve = points && points.length > 0 ? points : hourlyCurve(settings.hourly_rate);

  const minMinutes = Math.max(0, settings.min_minutes || 0);
  const incrementMinutes = Math.max(1, settings.increment_minutes || 1);

  const billed_minutes = billMinutes(elapsedMinutes, settings);
  const time_charge = priceFor(billed_minutes, curve);

  // Waiving drops exactly one block, never below the minimum.
  const waivedTo = Math.max(minMinutes, billed_minutes - incrementMinutes);
  const waivable_minutes = billed_minutes - waivedTo;
  const waive_amount = time_charge - priceFor(waivedTo, curve);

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

/** Price for a session typed in afterwards. Mirrors billiards.record_session. */
export function previewRecorded(
  minutes: number,
  settings: BillingSettings,
  points: PricingPoint[],
  foodTotal: number
): CorrectionPreview {
  const billed_minutes = billMinutes(minutes, settings);
  const time_charge = priceFor(billed_minutes, points.length > 0 ? points : hourlyCurve(settings.hourly_rate));
  return { billed_minutes, time_charge, total: time_charge + foodTotal };
}

export interface CorrectionPreview {
  billed_minutes: number;
  time_charge: number;
  total: number;
}

/**
 * Preview for "Fix the time" on a closed session. Mirrors
 * billiards.correct_session: replays the session's OWN frozen prices and
 * block rule, never today's — a price change since the customer paid must
 * not move a bill they already agreed to.
 */
export function previewCorrection(
  minutes: number,
  sold: SoldPricing,
  foodTotal: number
): CorrectionPreview {
  const billed_minutes = billMinutes(minutes, {
    hourly_rate: 0,
    min_minutes: sold.minMinutes,
    increment_minutes: sold.incrementMinutes,
    grace_minutes: sold.graceMinutes,
  });
  const time_charge = priceFor(billed_minutes, sold.points);
  return { billed_minutes, time_charge, total: time_charge + foodTotal };
}
