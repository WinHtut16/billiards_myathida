"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Minus, RefreshCw, Pencil, Trash2, PackageSearch } from "lucide-react";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { formatMoney } from "@/lib/format";
import { adjustStock, restockItem, deleteMenuItem } from "@/app/actions/menu";
import { Button } from "@/components/ui/button";
import { AddItemModal } from "@/components/menu/AddItemModal";
import { EditItemModal } from "@/components/menu/EditItemModal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { cn } from "@/lib/utils";
import type { MenuCategory, MenuItem } from "@/lib/types/database";

export function MenuPage({
  categories,
  items,
  isSuperadmin,
}: {
  categories: MenuCategory[];
  items: MenuItem[];
  isSuperadmin: boolean;
}) {
  const { t, lang } = useLang();
  const router = useRouter();
  const [activeCat, setActiveCat] = useState<string>("all");
  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<MenuItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MenuItem | null>(null);
  const [pending, startTransition] = useTransition();

  async function handleDelete() {
    if (!deleteTarget) return {};
    const result = await deleteMenuItem(deleteTarget.id);
    if (!result.error) {
      toast.success(t("toast_deleted"));
      router.refresh();
    }
    return result;
  }

  const categoryName = (id: string) => {
    const c = categories.find((x) => x.id === id);
    return c ? (lang === "en" ? c.name_en : c.name_my) : "";
  };

  const visibleItems = activeCat === "all" ? items : items.filter((i) => i.category_id === activeCat);

  function handleAdjust(itemId: string, delta: number) {
    startTransition(async () => {
      const result = await adjustStock(itemId, delta);
      if (result.error) toast.error(result.error);
      else router.refresh();
    });
  }

  function handleRestock(itemId: string) {
    startTransition(async () => {
      const result = await restockItem(itemId);
      if (result.error) toast.error(result.error);
      else {
        toast.success(t("toast_restocked"));
        router.refresh();
      }
    });
  }

  return (
    <div className="max-w-[900px] mx-auto animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="flex flex-wrap gap-2.5 items-center mb-4.5">
        <div className="flex gap-2 flex-wrap flex-1">
          <button
            onClick={() => setActiveCat("all")}
            className={cn(
              "rounded-full px-3.5 py-2 text-[13px] font-semibold border",
              activeCat === "all" ? "bg-primary text-primary-foreground border-primary" : "bg-card text-foreground border-border"
            )}
          >
            {t("cat_all")}
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              onClick={() => setActiveCat(c.id)}
              className={cn(
                "rounded-full px-3.5 py-2 text-[13px] font-semibold border",
                activeCat === c.id ? "bg-primary text-primary-foreground border-primary" : "bg-card text-foreground border-border"
              )}
            >
              {lang === "en" ? c.name_en : c.name_my}
            </button>
          ))}
        </div>
        {/* Catalogue work is superadmin-only in all three businesses now, so
            the control goes with the permission rather than failing on click. */}
        {isSuperadmin && (
          <Button onClick={() => setAddOpen(true)} className="h-auto py-2.5 px-4">
            <Plus size={18} />
            {t("add_item")}
          </Button>
        )}
      </div>

      {visibleItems.length === 0 && (
        <EmptyState
          icon={PackageSearch}
          message={t("menu_empty")}
          action={isSuperadmin ? { label: t("add_item"), onClick: () => setAddOpen(true) } : undefined}
        />
      )}

      <div className="flex flex-col gap-2.5">
        {visibleItems.map((item) => {
          const out = item.stock_qty <= 0;
          const low = !out && item.stock_qty <= item.low_stock_threshold;
          return (
            <div
              key={item.id}
              className="bg-card border border-border rounded-[14px] p-3.5 px-4 flex items-center gap-3.5 flex-wrap"
            >
              <div className="flex-1 basis-40 min-w-0">
                <div className="text-[15px] font-semibold">{lang === "en" ? item.name_en : item.name_my}</div>
                <div className="text-[12.5px] text-muted-foreground">
                  {lang === "en" ? item.name_my : item.name_en} · {categoryName(item.category_id)}
                </div>
              </div>
              <div className="text-right flex-none w-[110px]">
                <div className="text-[15px] font-bold font-mono">{formatMoney(item.price, lang)}</div>
                <div className="text-[11px] text-muted-foreground">{t("price")}</div>
              </div>
              <div className="flex-none w-[130px] flex flex-col items-end gap-1">
                <span
                  className={cn(
                    "text-[11px] font-semibold px-2.5 py-0.5 rounded-full",
                    out ? "bg-[var(--color-danger-soft)] text-destructive" : low ? "bg-warning-foreground text-warning" : "bg-secondary text-primary"
                  )}
                >
                  {out ? t("out_of_stock") : low ? t("low_stock") : t("in_stock")}
                </span>
                <div className="text-[11px] text-muted-foreground">
                  {t("stock")}: <span className="font-mono font-semibold">{item.stock_qty}</span>
                </div>
              </div>
              <div className="flex gap-1.5 flex-none">
                {/* Hand-editing stock is catalogue work: superadmin only, to
                    match futsal reward stock and game.set_stock. A plain admin
                    still sees the count, and still moves it the normal way --
                    by taking an order, which goes through add_order_item. */}
                {isSuperadmin && (
                  <>
                    <button
                      onClick={() => handleAdjust(item.id, -1)}
                      disabled={pending || item.stock_qty <= 0}
                      className="w-[34px] h-[34px] rounded-[9px] border border-border bg-card inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
                    >
                      <Minus size={16} />
                    </button>
                    <button
                      onClick={() => handleAdjust(item.id, 1)}
                      disabled={pending}
                      className="w-[34px] h-[34px] rounded-[9px] border border-border bg-card inline-flex items-center justify-center cursor-pointer"
                    >
                      <Plus size={16} />
                    </button>
                    <button
                      onClick={() => handleRestock(item.id)}
                      disabled={pending}
                      className="inline-flex items-center gap-1.5 h-[34px] px-3 rounded-[9px] border border-secondary bg-secondary text-primary text-[13px] font-semibold cursor-pointer"
                    >
                      <RefreshCw size={14} className={pending ? "animate-spin" : undefined} />
                      {t("restock")}
                    </button>
                  </>
                )}
                {isSuperadmin && (
                  <button
                    onClick={() => setEditTarget(item)}
                    className="w-[34px] h-[34px] rounded-[9px] border border-border bg-card inline-flex items-center justify-center cursor-pointer"
                  >
                    <Pencil size={15} />
                  </button>
                )}
                {isSuperadmin && (
                  <button
                    onClick={() => setDeleteTarget(item)}
                    className="w-[34px] h-[34px] rounded-[9px] border border-destructive/30 bg-[var(--color-danger-soft)] text-destructive inline-flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 size={15} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <AddItemModal
        open={addOpen}
        onOpenChange={setAddOpen}
        categories={categories}
        defaultCategoryId={activeCat === "all" ? categories[0]?.id ?? "" : activeCat}
      />
      {editTarget && (
        <EditItemModal
          open={!!editTarget}
          onOpenChange={(open) => !open && setEditTarget(null)}
          categories={categories}
          item={editTarget}
        />
      )}
      {deleteTarget && (
        <ConfirmDialog
          open={!!deleteTarget}
          onOpenChange={(open) => !open && setDeleteTarget(null)}
          title={t("delete_item_title")}
          description={t("delete_item_desc").replace("{name}", lang === "en" ? deleteTarget.name_en : deleteTarget.name_my)}
          confirmLabel={t("delete")}
          onConfirm={handleDelete}
        />
      )}
    </div>
  );
}
