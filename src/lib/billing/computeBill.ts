export interface BillingSettings {
  hourly_rate: number;
  min_minutes: number;
  increment_minutes: number;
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
}

/**
 * Mirrors the `checkout_session` SQL function exactly — used for the live
 * running-estimate on the dashboard/session screens. The database function
 * is the source of truth for the actual charged amount at checkout.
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

  const billed_minutes = Math.max(
    settings.min_minutes,
    Math.ceil(elapsedMinutes / settings.increment_minutes) * settings.increment_minutes
  );
  const time_charge = Math.round((settings.hourly_rate * billed_minutes) / 60);
  const food_total = order.reduce((sum, l) => sum + l.unit_price * l.qty, 0);

  return { billed_minutes, time_charge, food_total, total: time_charge + food_total };
}
