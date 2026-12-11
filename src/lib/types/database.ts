export type Role = "superadmin" | "admin";
export type Lang = "en" | "my";
export type SessionStatus = "active" | "closed";
export type PaymentMethod = "cash" | "kbzpay" | "wave" | "other";
export type StockReason = "sale" | "restock" | "adjustment" | "void_return";

// Plain `type` object literals (not `interface`) — interfaces don't satisfy
// the `extends Record<string, unknown>` constraint Supabase's generic
// client typing relies on, which silently collapses Row/Insert types to
// `never` everywhere they're used.
export type Admin = {
  id: string;
  full_name: string;
  phone: string | null;
  role: Role;
  preferred_lang: Lang;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
};

export type TableState = "free" | "reserved" | "occupied";

export type PoolTable = {
  id: string;
  name: string;
  display_order: number;
  is_active: boolean;
  // Added by billiards-gaming-parity-migration.sql — optional until it runs.
  state?: TableState;
};

/** One admin-set (duration, price) point on the rate card. */
export type PricingTierRow = {
  duration_minutes: number;
  rate: number;
  created_at: string;
};

export type AppSettings = {
  id: true;
  business_name: string;
  currency: string;
  hourly_rate: number;
  min_minutes: number;
  increment_minutes: number;
  grace_minutes: number;
};

export type MenuCategory = {
  id: string;
  name_en: string;
  name_my: string;
  display_order: number;
};

export type MenuItem = {
  id: string;
  category_id: string;
  name_en: string;
  name_my: string;
  price: number;
  stock_qty: number;
  low_stock_threshold: number;
  is_active: boolean;
};

export type Session = {
  id: string;
  /** null = a counter sale (drinks/snacks, no table). See billiards-counter-sale-migration.sql. */
  table_id: string | null;
  started_at: string;
  ended_at: string | null;
  status: SessionStatus;
  billed_minutes: number | null;
  waived_minutes: number;
  time_charge: number | null;
  food_total: number;
  total: number | null;
  payment_method: PaymentMethod | null;
  paid_at: string | null;
  opened_by: string;
  closed_by: string | null;
  void_reason: string | null;
  voided_by: string | null;
  voided_at: string | null;
  // Added by billiards-correct-session-migration.sql. Optional (not just
  // nullable): reads use select("*"), so a row from before that migration
  // has run simply lacks these keys — that absence is the feature-detect a
  // correction UI gates on, rather than a column that is always present but
  // sometimes null.
  actual_minutes?: number | null;
  rate_per_hour?: number | null;
  original_minutes?: number | null;
  original_billed_minutes?: number | null;
  original_total?: number | null;
  correction_reason?: string | null;
  corrected_by?: string | null;
  corrected_at?: string | null;
  // Added by billiards-gaming-parity-migration.sql.
  label?: string | null;
  sold_pricing?: unknown;
  is_recorded?: boolean;
  original_food_total?: number | null;
  food_edit_reason?: string | null;
  food_edited_by?: string | null;
  food_edited_at?: string | null;
  // Added by billiards-points-migration.sql - optional until it runs.
  customer_id?: string | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  points_rule?: unknown;
};

/** public.point_rules (hub, shared by all three businesses). */
export type PointRuleRow = {
  app: "futsal" | "game" | "billiards";
  block_minutes: number;
  points_per_block: number;
  is_active: boolean;
  updated_by: string | null;
  updated_at: string;
};

export type OrderItem = {
  id: string;
  session_id: string;
  menu_item_id: string;
  name_en: string;
  name_my: string;
  unit_price: number;
  qty: number;
  line_total: number;
  created_at: string;
};

export type StockMovement = {
  id: string;
  menu_item_id: string;
  change: number;
  reason: StockReason;
  session_id: string | null;
  created_by: string | null;
  created_at: string;
  // Added by billiards-stock-alignment-migration.sql — optional for the same
  // pre-migration reason as the Session correction fields above.
  note?: string | null;
};

type NoRelationships = { Relationships: [] };

/**
 * NOTE the schema key is `billiards`, not `public`.
 *
 * These tables live in the billiards schema of the shared futsal Supabase
 * project, and the client is created with db:{schema:'billiards'}. The
 * supabase-js generics look the schema name up as a key of this type, so if
 * this said `public` while the client said `billiards`, every .from() and
 * .rpc() would silently collapse to `never` and produce a wall of unrelated
 * type errors. The two must always agree.
 */
export type Database = {
  billiards: {
    Tables: {
      admins: { Row: Admin; Insert: Partial<Admin> & { id: string; full_name: string; role: Role }; Update: Partial<Admin> } & NoRelationships;
      pool_tables: { Row: PoolTable; Insert: Partial<PoolTable> & { name: string }; Update: Partial<PoolTable> } & NoRelationships;
      app_settings: { Row: AppSettings; Insert: Partial<AppSettings>; Update: Partial<AppSettings> } & NoRelationships;
      menu_categories: { Row: MenuCategory; Insert: Partial<MenuCategory> & { name_en: string; name_my: string }; Update: Partial<MenuCategory> } & NoRelationships;
      menu_items: { Row: MenuItem; Insert: Partial<MenuItem> & { category_id: string; name_en: string; name_my: string; price: number }; Update: Partial<MenuItem> } & NoRelationships;
      sessions: { Row: Session; Insert: Partial<Session> & { table_id: string; opened_by: string }; Update: Partial<Session> } & NoRelationships;
      order_items: { Row: OrderItem; Insert: Partial<OrderItem> & { session_id: string; menu_item_id: string; name_en: string; name_my: string; unit_price: number; qty: number }; Update: Partial<OrderItem> } & NoRelationships;
      pricing_tiers: { Row: PricingTierRow; Insert: Partial<PricingTierRow> & { duration_minutes: number; rate: number }; Update: Partial<PricingTierRow> } & NoRelationships;
      stock_movements: { Row: StockMovement; Insert: Partial<StockMovement> & { menu_item_id: string; change: number; reason: StockReason }; Update: Partial<StockMovement> } & NoRelationships;
    };
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    Views: {};
    Functions: {
      checkout_session: { Args: { p_session_id: string; p_payment_method: PaymentMethod; p_waive_blocks?: number }; Returns: Session };
      void_active_session: { Args: { p_session_id: string; p_payment_method: PaymentMethod; p_reason: string; p_void_food?: boolean }; Returns: Session };
      void_closed_session_time: { Args: { p_session_id: string; p_reason: string; p_void_food?: boolean }; Returns: Session };
      add_order_item: { Args: { p_session_id: string; p_menu_item_id: string; p_qty?: number }; Returns: OrderItem };
      remove_order_item: { Args: { p_session_id: string; p_menu_item_id: string; p_qty?: number }; Returns: void };
      adjust_stock: { Args: { p_menu_item_id: string; p_delta: number; p_reason?: "restock" | "adjustment" }; Returns: MenuItem };
      set_menu_item_active: { Args: { p_menu_item_id: string; p_active: boolean }; Returns: void };
      correct_session: { Args: { p_session_id: string; p_minutes: number; p_reason: string }; Returns: Session };
      // billiards-gaming-parity-migration.sql
      open_session: { Args: { p_table_id: string; p_label?: string | null }; Returns: string };
      record_session: {
        Args: { p_table_id: string; p_minutes: number; p_items?: { menuItemId: string; qty: number }[]; p_label?: string | null };
        Returns: string;
      };
      // billiards-counter-sale-migration.sql
      record_counter_sale: {
        Args: { p_items: { menuItemId: string; qty: number }[]; p_label?: string | null };
        Returns: string;
      };
      cancel_active_session: { Args: { p_session_id: string; p_reason: string }; Returns: void };
      edit_session_food: {
        Args: {
          p_session_id: string;
          p_changes: (
            | { kind: "add"; menu_item_id: string; qty: number }
            | { kind: "remove"; order_item_id: string }
            | { kind: "set_qty"; order_item_id: string; qty: number }
          )[];
          p_reason: string;
        };
        Returns: Session;
      };
      set_table_state: { Args: { p_table_id: string; p_state: TableState }; Returns: void };
      // billiards-points-migration.sql
      set_session_customer: {
        Args: { p_session_id: string; p_phone: string | null };
        Returns: { customer_id: string | null; username: string | null; phone: string | null; points: number };
      };
      replace_pricing_tiers: {
        Args: {
          p_points: { duration_minutes: number; rate: number }[];
          p_min_minutes: number;
          p_increment_minutes: number;
          p_grace_minutes: number;
        };
        Returns: void;
      };
      delete_closed_sessions: { Args: { p_to: string; p_from: string | null }; Returns: number };
      set_preferred_lang: { Args: { lang: Lang }; Returns: void };
      update_own_profile: { Args: { p_full_name: string; p_phone: string | null }; Returns: void };
      // Authorization now comes from the shared per-business grants in the
      // public schema; these two wrap it so RLS and app code cannot disagree.
      is_active_admin: { Args: Record<string, never>; Returns: boolean };
      is_superadmin: { Args: Record<string, never>; Returns: boolean };
      // Perf audit (2026-09-18), supabase/perf-rls-initplan-migration.sql —
      // NOT YET APPLIED to production (owner must run it first). Declared
      // with `out` params, not `returns table(...)/setof` — same
      // single-composite-row shape as checkout_session's `returns sessions`
      // below, so `data` is one object, not an array to unwrap. getAllTimeSummary
      // falls back to the old paged-sum path if the RPC errors (e.g.
      // not-yet-run migration) — same defensive-read pattern as getSettings()
      // against a column that hasn't been added yet.
      sessions_summary: {
        Args: { p_from?: string | null; p_to?: string | null };
        // table_revenue / counter_count come with billiards-counter-sale-migration.sql;
        // optional so the older function shape still type-checks.
        Returns: {
          revenue: number;
          time_revenue: number;
          food_revenue: number;
          session_count: number;
          table_revenue?: number;
          counter_count?: number;
        };
      };
      // Perf, supabase/migrations/0007_me_rpc.sql — NOT YET APPLIED to
      // production. Collapses (app)/layout.tsx's 3 parallel reads (admin row,
      // settings, superadmin rank) into 1 round trip. Same OUT-param,
      // single-composite-row shape as sessions_summary above. getMe()
      // (src/lib/data/me.ts) falls back to the pre-existing 3-call path on
      // PGRST202 until the migration is confirmed applied.
      me: {
        Args: Record<string, never>;
        Returns: { full_name: string; is_active: boolean; is_superadmin: boolean; business_name: string } | null;
      };
    };
  };
  /**
   * The hub's shared points objects, reached with .schema("public"). Only what
   * this zone uses - not a full typing of the hub's public schema.
   */
  public: {
    Tables: {
      point_rules: { Row: PointRuleRow; Insert: Partial<PointRuleRow> & { app: PointRuleRow["app"] }; Update: Partial<PointRuleRow> } & NoRelationships;
    };
    // eslint-disable-next-line @typescript-eslint/no-empty-object-type
    Views: {};
    Functions: {
      find_customer_by_phone: { Args: { p_phone: string }; Returns: { id: string; username: string; phone: string }[] };
      set_point_rule: {
        Args: { p_app: "game" | "billiards"; p_block_minutes: number; p_points_per_block: number; p_is_active: boolean };
        Returns: PointRuleRow;
      };
      // loyalty-zone-admin-migration.sql (hub). jsonb results are mapped in
      // src/lib/data/points.ts, so they stay `unknown` here.
      loyalty_rewards: { Args: { p_app: "billiards" }; Returns: unknown };
      loyalty_save_reward: {
        Args: {
          p_app: "billiards";
          p_id: string | null;
          p_name: string;
          p_name_my: string;
          p_description: string;
          p_description_my: string;
          p_points_cost: number;
          p_stock: number | null;
        };
        Returns: unknown;
      };
      loyalty_set_reward_active: { Args: { p_app: "billiards"; p_id: string; p_active: boolean }; Returns: unknown };
      loyalty_delete_reward: { Args: { p_app: "billiards"; p_id: string }; Returns: undefined };
      loyalty_requests: { Args: { p_app: "billiards"; p_scope: "pending" | "history"; p_limit?: number }; Returns: unknown };
      loyalty_pending_count: { Args: { p_app: "billiards" }; Returns: number };
      loyalty_resolve_request: {
        Args: { p_app: "billiards"; p_id: string; p_action: "approve" | "reject"; p_notes?: string | null };
        Returns: undefined;
      };
      loyalty_clear_history: { Args: { p_app: "billiards"; p_ids: string[] }; Returns: number };
      loyalty_customers: {
        Args: { p_app: "billiards"; p_search?: string | null; p_limit?: number; p_offset?: number };
        Returns: unknown;
      };
      loyalty_customer: { Args: { p_app: "billiards"; p_customer: string }; Returns: unknown };
      loyalty_adjust_points: {
        Args: { p_app: "billiards"; p_customer: string; p_delta: number; p_reason: string };
        Returns: number;
      };
    };
  };
};
