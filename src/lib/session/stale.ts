// A session running this long almost always means staff forgot to check the
// table out (not a real 3h+ play session) — shared by the dashboard warning
// badge (TableCard) and the checkout modal's void-time-charge auto-expand.
export const STALE_SESSION_MINUTES = 180;
