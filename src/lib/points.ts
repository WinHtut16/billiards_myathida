/** public.point_rules for billiards: N points per full block of paid minutes. */
export type PointRule = {
  blockMinutes: number;
  pointsPerBlock: number;
  isActive: boolean;
};

/** A registered customer (shared hub account) attached to a session. */
export type SessionCustomer = {
  id: string;
  name: string;
  phone: string;
};

/**
 * Points a session earns: N per FULL block of billed minutes, nothing for a
 * part block. Display only - the ledger is written by the database
 * (public.sync_session_points) from the rule frozen on the session, so this
 * can never award anything by itself. Same as the game shop's pointsFor.
 */
export function pointsFor(paidMinutes: number, rule: PointRule | null | undefined): number {
  if (!rule || !rule.isActive || rule.blockMinutes <= 0 || rule.pointsPerBlock <= 0) return 0;
  return Math.floor(Math.max(0, paidMinutes) / rule.blockMinutes) * rule.pointsPerBlock;
}

/** Shape of public.point_rules / sessions.points_rule, as stored. */
export function mapPointRule(raw: unknown): PointRule | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const block = Number(r.block_minutes);
  const per = Number(r.points_per_block);
  if (!Number.isFinite(block) || !Number.isFinite(per)) return null;
  return { blockMinutes: block, pointsPerBlock: per, isActive: Boolean(r.is_active) };
}

/** Is the points rule on and worth something? */
export function pointsAreOn(rule: PointRule | null | undefined): boolean {
  return !!rule && rule.isActive && rule.pointsPerBlock > 0;
}

/** How long any admin may add a missing customer to a finished session. */
export const LATE_CUSTOMER_DAYS = 7;

/**
 * Is a finished session still open for admins to add its missing customer?
 * Display only: billiards.set_session_customer() enforces the same 7 days.
 */
export function withinLateWindow(finishedAt: string | null, now: number = Date.now()): boolean {
  return !!finishedAt && now - new Date(finishedAt).getTime() < LATE_CUSTOMER_DAYS * 86_400_000;
}

/** 09xxxxxxx shown as 09•••••1234 on shared screens. */
export function maskPhone(phone: string): string {
  return phone.length > 6 ? `${phone.slice(0, 2)}•••••${phone.slice(-4)}` : phone;
}

// ── Points admin (Points section), via the hub's public.loyalty_* functions ──

export type LoyaltyReward = {
  id: string;
  name: string;
  nameMy: string | null;
  description: string | null;
  descriptionMy: string | null;
  pointsCost: number;
  stock: number | null;
  isActive: boolean;
};

export type LoyaltyRequest = {
  id: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  requestedAt: string;
  resolvedAt: string | null;
  notes: string | null;
  pointsCost: number;
  reward: { id: string; name: string; nameMy: string | null };
  customer: { id: string; username: string; phone: string | null; balance: number };
};

export type LoyaltyCustomerRow = {
  id: string;
  username: string;
  phone: string | null;
  balance: number;
  earned: number;
  lastActivity: string | null;
};

export type LoyaltyTxn = {
  id: string;
  createdAt: string;
  pointsDelta: number;
  type: "earn" | "redeem" | "adjustment";
  note: string | null;
  rewardName: string | null;
  fromSession: boolean;
};

export type LoyaltyCustomer = {
  id: string;
  username: string;
  phone: string | null;
  createdAt: string;
  balance: number;
  earned: number;
  redeemed: number;
  transactions: LoyaltyTxn[];
};

/** "9 Nov 2026, 14:05" in Yangon time, for request and history rows. */
export function formatWhen(iso: string, withTime = true): string {
  return new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone: "Asia/Yangon",
  });
}
