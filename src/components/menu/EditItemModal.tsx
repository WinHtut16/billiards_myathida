"use client";

import { useActionState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { updateMenuItem } from "@/app/actions/menu";
import { useLang } from "@/lib/i18n/LanguageProvider";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { MenuCategory, MenuItem } from "@/lib/types/database";

interface State {
  error?: string;
  savedAt?: number;
}

export function EditItemModal({
  open,
  onOpenChange,
  categories,
  item,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: MenuCategory[];
  item: MenuItem;
}) {
  const { t } = useLang();
  const router = useRouter();
  const [state, formAction, pending] = useActionState<State, FormData>(async (_prev, formData) => {
    const result = await updateMenuItem(formData);
    return result.error ? { error: result.error } : { savedAt: Date.now() };
  }, {});

  const lastHandled = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (state.savedAt && state.savedAt !== lastHandled.current) {
      lastHandled.current = state.savedAt;
      toast.success(t("toast_saved"));
      onOpenChange(false);
      router.refresh();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.savedAt]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle>{t("edit_item_title")}</DialogTitle>
        </DialogHeader>
        <form action={formAction} className="flex flex-col gap-3.5">
          <input type="hidden" name="id" value={item.id} />
          <div>
            <Label className="mb-1.5 text-[12.5px] font-semibold text-foreground">Category</Label>
            <select
              name="category_id"
              defaultValue={item.category_id}
              className="w-full border border-input rounded-[10px] px-3 py-2.5 text-sm bg-card"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name_en}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="edit_name_en" className="mb-1.5 text-[12.5px] font-semibold text-foreground">
              {t("name")} (EN)
            </Label>
            <Input id="edit_name_en" name="name_en" defaultValue={item.name_en} required />
          </div>
          <div>
            <Label htmlFor="edit_name_my" className="mb-1.5 text-[12.5px] font-semibold text-foreground">
              {t("name")} (မြန်မာ)
            </Label>
            <Input id="edit_name_my" name="name_my" defaultValue={item.name_my} />
          </div>
          <div className="flex gap-3">
            <div className="flex-1">
              <Label htmlFor="edit_price" className="mb-1.5 text-[12.5px] font-semibold text-foreground">
                {t("price")}
              </Label>
              <Input id="edit_price" name="price" type="number" min={0} defaultValue={item.price} required className="font-mono" />
            </div>
            <div className="flex-1">
              <Label htmlFor="edit_stock" className="mb-1.5 text-[12.5px] font-semibold text-foreground">
                {t("stock")}
              </Label>
              <Input id="edit_stock" name="stock" type="number" min={0} defaultValue={item.stock_qty} className="font-mono" />
            </div>
          </div>

          {state.error && <div className="text-sm text-destructive">{state.error}</div>}

          <Button type="submit" loading={pending} className="w-full h-auto py-3 mt-1">
            {t("set_save")}
          </Button>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} className="w-full h-auto py-2.5 text-muted-foreground">
            {t("cancel")}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
