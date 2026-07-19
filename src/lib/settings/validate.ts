export interface SettingsInput {
  businessName: string;
  hourlyRate: number;
  minMinutes: number;
  incrementMinutes: number;
  graceMinutes: number;
}

/**
 * `min_minutes`/`increment_minutes` of 0 would divide-by-zero in the
 * `checkout_session` SQL function (the table could never be closed again)
 * and produce an `Infinity` running estimate client-side — reject before
 * either of those can happen. Kept as a plain function so it's unit-testable
 * without a live Supabase client (mirrors `computeBill`/`phone.ts`).
 */
export function validateSettingsInput(input: SettingsInput): string | null {
  const { businessName, hourlyRate, minMinutes, incrementMinutes, graceMinutes } = input;

  if (
    !businessName ||
    [hourlyRate, minMinutes, incrementMinutes, graceMinutes].some((n) => !Number.isFinite(n) || n < 0)
  ) {
    return "Please fill in all fields with valid numbers.";
  }
  if (minMinutes < 1 || incrementMinutes < 1) {
    return "Minimum and increment minutes must be at least 1.";
  }
  return null;
}
