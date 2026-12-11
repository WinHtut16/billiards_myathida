/**
 * What a billiards backup contains.
 *
 * Declarative, same shape as the futsal and game-shop exporters: the route
 * handler knows nothing about pool halls, so adding a table later is a row
 * here rather than a change to the exporter.
 */
import type { Database } from "@/lib/types/database";

type Tables = Database["billiards"]["Tables"];

/**
 * A column of one specific table.
 *
 * `key` is keyof that table's Row, not `string`. This is not tidiness: the
 * first version of this file put grace_minutes on the Sessions sheet, and it
 * lives on app_settings. `string` accepted it, the build passed, and the bug
 * surfaced as "column sessions.grace_minutes does not exist" the first time a
 * human pressed Download - which is exactly when a backup must not fail. Typed
 * this way, tsc refuses it.
 */
export type Col<T extends keyof Tables> = {
  key: keyof Tables[T]["Row"] & string;
  header: string;
  width?: number;
};

/**
 * The tables a backup may read. A union rather than `string` because this repo
 * has generated database types - so a typo in a table name is a compile error
 * here instead of a 500 at download time, which is exactly when you least want
 * to discover it.
 */
export type ExportTable =
  | "sessions"
  | "order_items"
  | "stock_movements"
  | "menu_items"
  | "menu_categories"
  | "pool_tables"
  | "app_settings"
  | "pricing_tiers"
  | "admins";

export type TableSpec<T extends ExportTable = ExportTable> = {
  sheet: string;
  table: T;
  orderCol: keyof Tables[T]["Row"] & string;
  /**
   * null = snapshot table, always exported whole. Prices, tables, menu and
   * staff are current state - what you need to REBUILD the hall - so cutting
   * them to a date window would produce a backup you cannot restore from.
   */
  filter: { col: keyof Tables[T]["Row"] & string } | null;
  columns: Col<T>[];
};

/**
 * Each entry is checked against its OWN table, which a plain TableSpec[] would
 * not do - the union would let a sessions column satisfy a menu_items spec.
 */
type AnySpec = { [T in ExportTable]: TableSpec<T> }[ExportTable];

export const SPECS: AnySpec[] = [
  {
    sheet: "Sessions",
    table: "sessions",
    orderCol: "started_at",
    filter: { col: "started_at" },
    columns: [
      { key: "id", header: "Session ID", width: 38 },
      { key: "started_at", header: "Started", width: 24 },
      { key: "ended_at", header: "Ended", width: 24 },
      { key: "status", header: "Status", width: 12 },
      // Blank table = a counter sale (drinks/snacks, no table).
      { key: "table_id", header: "Table ID (blank = counter sale)", width: 38 },
      { key: "billed_minutes", header: "Billed Minutes", width: 15 },
      { key: "waived_minutes", header: "Waived Minutes", width: 15 },
      { key: "time_charge", header: "Time Charge", width: 13 },
      { key: "food_total", header: "Food & Drink", width: 13 },
      { key: "total", header: "Total", width: 12 },
      { key: "payment_method", header: "Paid By", width: 12 },
      { key: "paid_at", header: "Paid At", width: 24 },
      { key: "opened_by", header: "Opened By", width: 38 },
      { key: "closed_by", header: "Closed By", width: 38 },
      // Without these a corrected session reads as an unexplained zero.
      { key: "void_reason", header: "Correction Reason", width: 30 },
      { key: "voided_by", header: "Corrected By", width: 38 },
      { key: "voided_at", header: "Corrected At", width: 24 },
      { key: "label", header: "Customer Note", width: 20 },
      { key: "is_recorded", header: "Typed In", width: 10 },
      { key: "original_food_total", header: "Food Before Edit", width: 16 },
      { key: "food_edit_reason", header: "Food Edit Reason", width: 30 },
      { key: "food_edited_by", header: "Food Edited By", width: 38 },
      { key: "food_edited_at", header: "Food Edited At", width: 24 },
    ],
  },
  {
    sheet: "Order Items",
    table: "order_items",
    orderCol: "created_at",
    filter: { col: "created_at" },
    columns: [
      { key: "id", header: "Line ID", width: 38 },
      { key: "session_id", header: "Session ID", width: 38 },
      { key: "name_en", header: "Item", width: 22 },
      { key: "name_my", header: "Item (MY)", width: 22 },
      { key: "unit_price", header: "Unit Price", width: 12 },
      { key: "qty", header: "Qty", width: 8 },
      { key: "line_total", header: "Line Total", width: 12 },
      { key: "created_at", header: "When", width: 24 },
    ],
  },
  {
    sheet: "Stock Movements",
    table: "stock_movements",
    orderCol: "created_at",
    filter: { col: "created_at" },
    columns: [
      { key: "created_at", header: "When", width: 24 },
      { key: "menu_item_id", header: "Item ID", width: 38 },
      { key: "change", header: "Change", width: 10 },
      { key: "reason", header: "Reason", width: 14 },
      { key: "session_id", header: "Session ID", width: 38 },
      { key: "created_by", header: "By", width: 38 },
    ],
  },
  {
    sheet: "Menu Items",
    table: "menu_items",
    orderCol: "name_en",
    filter: null,
    columns: [
      { key: "id", header: "Item ID", width: 38 },
      { key: "category_id", header: "Category ID", width: 38 },
      { key: "name_en", header: "Name", width: 22 },
      { key: "name_my", header: "Name (MY)", width: 22 },
      { key: "price", header: "Price", width: 12 },
      { key: "stock_qty", header: "Stock", width: 10 },
      { key: "low_stock_threshold", header: "Low Stock At", width: 13 },
      { key: "is_active", header: "On Sale", width: 10 },
    ],
  },
  {
    sheet: "Menu Categories",
    table: "menu_categories",
    orderCol: "display_order",
    filter: null,
    columns: [
      { key: "id", header: "Category ID", width: 38 },
      { key: "name_en", header: "Name", width: 22 },
      { key: "name_my", header: "Name (MY)", width: 22 },
      { key: "display_order", header: "Order", width: 8 },
    ],
  },
  {
    sheet: "Tables",
    table: "pool_tables",
    orderCol: "display_order",
    filter: null,
    columns: [
      { key: "id", header: "Table ID", width: 38 },
      { key: "name", header: "Name", width: 16 },
      { key: "display_order", header: "Order", width: 8 },
      { key: "is_active", header: "Active", width: 10 },
      { key: "state", header: "State", width: 10 },
    ],
  },
  {
    sheet: "Rate Card",
    table: "pricing_tiers",
    orderCol: "duration_minutes",
    filter: null,
    columns: [
      { key: "duration_minutes", header: "Minutes", width: 10 },
      { key: "rate", header: "Price", width: 12 },
    ],
  },
  {
    sheet: "Settings",
    table: "app_settings",
    orderCol: "id",
    filter: null,
    columns: [
      { key: "business_name", header: "Business Name", width: 26 },
      { key: "currency", header: "Currency", width: 10 },
      { key: "hourly_rate", header: "Hourly Rate", width: 13 },
      { key: "min_minutes", header: "Minimum Minutes", width: 16 },
      { key: "increment_minutes", header: "Increment Minutes", width: 17 },
      { key: "grace_minutes", header: "Grace Minutes", width: 14 },
    ],
  },
  {
    sheet: "Staff",
    table: "admins",
    orderCol: "created_at",
    filter: null,
    columns: [
      { key: "id", header: "Staff ID", width: 38 },
      { key: "full_name", header: "Name", width: 22 },
      { key: "phone", header: "Phone", width: 16 },
      { key: "role", header: "Role", width: 12 },
      { key: "is_active", header: "Active", width: 10 },
      { key: "created_at", header: "Added At", width: 24 },
    ],
  },
];

export type Bounds = { startDate: string; endDate: string } | null;

/** Myanmar is UTC+06:30, no DST. Day boundaries are local, not UTC. */
export const MY_OFFSET = "+06:30";
