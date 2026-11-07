"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Star } from "lucide-react";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { setPointRule } from "@/app/actions/pricing";
import { Button } from "@/components/ui/button";
import type { PointRule } from "@/lib/points";

/**
 * Billiards' points rule: N points per FULL block of paid minutes.
 *
 * Ships switched off - the client has not decided billiards' points yet - so
 * a placeholder line says what to fill in. Every admin can read it (staff
 * get asked "how many points?"); only a superadmin can save it, and the
 * database enforces that, not this component.
 */
export function PointsRuleCard({
  state,
  canEdit,
}: {
  state: { ok: true; rule: PointRule | null } | { ok: false };
  canEdit: boolean;
}) {
  const { t } = useLang();
  const [pending, startTransition] = useTransition();
  const rule = state.ok ? state.rule : null;
  const [draft, setDraft] = useState<PointRule>(rule ?? { blockMinutes: 60, pointsPerBlock: 0, isActive: false });

  if (!state.ok) {
    return (
      <div className="bg-card border border-border rounded-[14px] p-5">
        <div className="text-[15px] font-bold mb-1">{t("pts_rule_title")}</div>
        <div className="text-[12.5px] text-muted-foreground">{t("pts_rule_unavailable")}</div>
      </div>
    );
  }

  const notSet = !rule || (!rule.isActive && rule.pointsPerBlock === 0);
  const dirty =
    !rule ||
    draft.blockMinutes !== rule.blockMinutes ||
    draft.pointsPerBlock !== rule.pointsPerBlock ||
    draft.isActive !== rule.isActive;
  const invalid =
    !Number.isInteger(draft.blockMinutes) || draft.blockMinutes < 1 || draft.blockMinutes > 1440 ||
    !Number.isInteger(draft.pointsPerBlock) || draft.pointsPerBlock < 0;

  const save = () =>
    startTransition(async () => {
      const r = await setPointRule(draft);
      if (r.error) toast.error(r.error);
      else toast.success(t("pts_rule_saved"));
    });

  const fields: { key: "blockMinutes" | "pointsPerBlock"; label: string; min: number }[] = [
    { key: "blockMinutes", label: t("pts_rule_block"), min: 1 },
    { key: "pointsPerBlock", label: t("pts_rule_points"), min: 0 },
  ];

  return (
    <div className="bg-card border border-border rounded-[14px] p-5">
      <div className="flex items-center gap-2 mb-1">
        <Star className="size-4 text-primary" />
        <div className="text-[15px] font-bold">{t("pts_rule_title")}</div>
      </div>
      <div className="text-[12.5px] text-muted-foreground mb-4">{t("pts_rule_sub")}</div>

      {notSet && (
        <div className="text-[12.5px] rounded-lg bg-secondary px-3 py-2.5 mb-4">{t("pts_rule_placeholder")}</div>
      )}

      <div className="flex flex-col gap-3.5">
        {fields.map((f) => (
          <div key={f.key} className="flex items-center justify-between gap-3">
            <div className="text-[13.5px] font-semibold">{f.label}</div>
            <input
              type="number"
              min={f.min}
              value={draft[f.key]}
              disabled={!canEdit || pending}
              onChange={(e) => setDraft((d) => ({ ...d, [f.key]: Math.floor(Number(e.target.value) || 0) }))}
              className="w-[120px] rounded-lg border border-border bg-card px-3 py-2 text-right text-[14px] font-semibold font-mono outline-none disabled:bg-muted disabled:text-muted-foreground"
            />
          </div>
        ))}
        <label className="flex items-center justify-between gap-3 cursor-pointer">
          <span className="text-[13.5px] font-semibold">{t("pts_rule_active")}</span>
          <input
            type="checkbox"
            checked={draft.isActive}
            disabled={!canEdit || pending}
            onChange={(e) => setDraft((d) => ({ ...d, isActive: e.target.checked }))}
            className="size-4"
          />
        </label>
      </div>

      {invalid && <div className="text-[12px] text-destructive mt-2">{t("pts_rule_invalid")}</div>}
      <div className="text-[11.5px] text-muted-foreground mt-3">{t("pts_rule_future")}</div>

      <Button className="w-full mt-4" onClick={save} disabled={!canEdit || pending || !dirty || invalid}>
        {t("pts_rule_save")}
      </Button>
    </div>
  );
}
