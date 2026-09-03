"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Check, Loader2 } from "lucide-react";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { updateSettings, addTable, renameTable, toggleTableActive } from "@/app/actions/settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { AppSettings, PoolTable } from "@/lib/types/database";

interface State {
  error?: string;
  savedAt?: number;
}

const MAX_TABLES = 7;

export function SettingsPage({ settings, tables }: { settings: AppSettings; tables: PoolTable[] }) {
  const { t } = useLang();
  const router = useRouter();
  const [renamePending, startRenameTransition] = useTransition();
  const [addPending, startAddTransition] = useTransition();
  const [isToggling, startToggleTransition] = useTransition();
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [names, setNames] = useState<Record<string, string>>(
    Object.fromEntries(tables.map((tb) => [tb.id, tb.name]))
  );

  const [state, formAction, formPending] = useActionState<State, FormData>(async (_prev, formData) => {
    const result = await updateSettings(formData);
    return result.error ? { error: result.error } : { savedAt: Date.now() };
  }, {});

  const lastHandled = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (state.savedAt && state.savedAt !== lastHandled.current) {
      lastHandled.current = state.savedAt;
      toast.success(t("toast_saved"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.savedAt]);

  function commitRename(tableId: string) {
    const name = names[tableId]?.trim();
    if (!name) return;
    startRenameTransition(async () => {
      const result = await renameTable(tableId, name);
      if (result.error) toast.error(result.error);
    });
  }

  function handleToggle(tableId: string, nextActive: boolean) {
    setTogglingId(tableId);
    startToggleTransition(async () => {
      const result = await toggleTableActive(tableId, nextActive);
      if (result.error) toast.error(result.error);
      else router.refresh();
      setTogglingId(null);
    });
  }

  function handleAddTable() {
    startAddTransition(async () => {
      const result = await addTable();
      if (result.error) toast.error(result.error);
      else router.refresh();
    });
  }

  return (
    <div className="max-w-[720px] mx-auto animate-in fade-in slide-in-from-bottom-2 duration-300 flex flex-col gap-4">
      <form action={formAction} className="contents">
        <div className="bg-card border border-border rounded-[14px] p-5">
          <div className="text-[15px] font-bold mb-4">{t("set_general")}</div>
          <Label htmlFor="business_name" className="mb-1.5 text-[13px] font-semibold text-foreground">
            {t("set_biz")}
          </Label>
          <Input id="business_name" name="business_name" defaultValue={settings.business_name} className="mb-4" />
          <Label htmlFor="currency" className="mb-1.5 text-[13px] font-semibold text-foreground">
            {t("set_currency")}
          </Label>
          <Input id="currency" value={settings.currency} disabled className="bg-muted text-muted-foreground" />
        </div>

        <div className="bg-card border border-border rounded-[14px] p-5 mt-4">
          <div className="text-[15px] font-bold mb-1">{t("set_pricing")}</div>
          <div className="text-[12.5px] text-muted-foreground mb-4">{t("set_rate_hint")}</div>
          <div className="grid gap-3.5" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))" }}>
            <div>
              <Label htmlFor="hourly_rate" className="mb-1.5 text-[13px] font-semibold text-foreground">
                {t("set_rate")}
              </Label>
              <Input id="hourly_rate" name="hourly_rate" type="number" min={0} defaultValue={settings.hourly_rate} className="font-mono" />
            </div>
            <div>
              <Label htmlFor="min_minutes" className="mb-1.5 text-[13px] font-semibold text-foreground">
                {t("set_min")}
              </Label>
              <Input id="min_minutes" name="min_minutes" type="number" min={0} defaultValue={settings.min_minutes} className="font-mono" />
            </div>
            <div>
              <Label htmlFor="increment_minutes" className="mb-1.5 text-[13px] font-semibold text-foreground">
                {t("set_inc")}
              </Label>
              <Input id="increment_minutes" name="increment_minutes" type="number" min={0} defaultValue={settings.increment_minutes} className="font-mono" />
            </div>
            <div>
              <Label htmlFor="grace_minutes" className="mb-1.5 text-[13px] font-semibold text-foreground">
                {t("set_grace")}
              </Label>
              <Input id="grace_minutes" name="grace_minutes" type="number" min={0} defaultValue={settings.grace_minutes} className="font-mono" />
            </div>
          </div>
          <div className="text-[12.5px] text-muted-foreground mt-3">{t("set_grace_hint")}</div>
        </div>

        {state.error && <div className="text-sm text-destructive mt-2">{state.error}</div>}

        <Button type="submit" loading={formPending} className="self-start h-auto py-3.5 px-6.5 mt-4">
          <Check size={18} />
          {t("set_save")}
        </Button>
      </form>

      <div className="bg-card border border-border rounded-[14px] p-5">
        <div className="flex items-center justify-between mb-3.5">
          <div className="text-[15px] font-bold">{t("set_tables")}</div>
          <button
            onClick={handleAddTable}
            disabled={addPending || tables.length >= MAX_TABLES}
            className="inline-flex items-center gap-1.5 bg-secondary border border-secondary text-primary rounded-[10px] px-3.5 py-2.5 text-[13px] font-semibold cursor-pointer disabled:opacity-50"
          >
            {addPending ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />}
            {t("set_add_table")}
          </button>
        </div>
        <div className="flex flex-col gap-2.5">
          {tables.map((tb) => {
            const rowToggling = isToggling && togglingId === tb.id;
            return (
              <div key={tb.id} className="flex items-center gap-2.5 py-2 border-b border-border">
                <Input
                  value={names[tb.id] ?? tb.name}
                  onChange={(e) => setNames((prev) => ({ ...prev, [tb.id]: e.target.value }))}
                  onBlur={() => commitRename(tb.id)}
                  disabled={renamePending}
                  className="flex-1 rounded-[9px] py-2.5"
                />
                <button
                  onClick={() => handleToggle(tb.id, !tb.is_active)}
                  disabled={rowToggling}
                  className={cn(
                    "h-[38px] px-3.5 rounded-[9px] border text-[13px] font-semibold cursor-pointer flex-none inline-flex items-center gap-1.5 disabled:opacity-70",
                    tb.is_active ? "border-secondary bg-secondary text-primary" : "border-border bg-background text-muted-foreground"
                  )}
                >
                  {rowToggling && <Loader2 size={14} className="animate-spin" />}
                  {tb.is_active ? t("adm_active") : t("adm_disabled")}
                </button>
              </div>
            );
          })}
        </div>
        <div className="text-xs text-muted-foreground mt-3">{t("set_tables_hint")}</div>
      </div>
    </div>
  );
}
