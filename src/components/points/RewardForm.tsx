"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ArrowLeft } from "lucide-react";
import { saveReward } from "@/app/actions/points";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLang } from "@/lib/i18n/LanguageProvider";
import type { DictKey } from "@/lib/i18n/dictionary";
import type { LoyaltyReward } from "@/lib/points";

/** Create or edit one reward (owner only - the database checks too). */
export function RewardForm({ reward }: { reward: LoyaltyReward | null }) {
  const { t } = useLang();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [form, setForm] = useState({
    name: reward?.name ?? "",
    nameMy: reward?.nameMy ?? "",
    description: reward?.description ?? "",
    descriptionMy: reward?.descriptionMy ?? "",
    pointsCost: reward ? String(reward.pointsCost) : "",
    stock: reward?.stock == null ? "" : String(reward.stock),
  });

  const fields: { k: keyof typeof form; label: DictKey; type?: string; max?: number; required?: boolean }[] = [
    { k: "name", label: "ptsadm_form_name", max: 100, required: true },
    { k: "nameMy", label: "ptsadm_form_nameMy", max: 100 },
    { k: "description", label: "ptsadm_form_description", max: 1000 },
    { k: "descriptionMy", label: "ptsadm_form_descriptionMy", max: 1000 },
  ];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const res = await saveReward({
        id: reward?.id ?? null,
        name: form.name,
        nameMy: form.nameMy,
        description: form.description,
        descriptionMy: form.descriptionMy,
        pointsCost: Number(form.pointsCost),
        stock: form.stock.trim() === "" ? null : Number(form.stock),
      });
      if (res.error) {
        setError(res.error);
        return;
      }
      toast.success(t("ptsadm_saved"));
      router.push("/points/rewards");
    });
  };

  return (
    <form onSubmit={submit} className="bg-card border border-border rounded-[14px] p-5 flex flex-col gap-4">
      <Link href="/points/rewards" prefetch={false} className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground w-fit">
        <ArrowLeft size={15} />
        {t("ptsadm_form_back")}
      </Link>
      <h2 className="text-[16px] font-bold m-0">{t(reward ? "ptsadm_form_titleEdit" : "ptsadm_form_titleNew")}</h2>
      {error && <div className="text-[13px] text-destructive">{error}</div>}

      {fields.map((f) => (
        <div key={f.k} className="flex flex-col gap-1.5">
          <Label htmlFor={`r-${f.k}`}>{t(f.label)}</Label>
          <Input
            id={`r-${f.k}`}
            value={form[f.k]}
            maxLength={f.max}
            required={f.required}
            onChange={(e) => setForm((s) => ({ ...s, [f.k]: e.target.value }))}
          />
        </div>
      ))}

      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="r-cost">{t("ptsadm_form_cost")}</Label>
          <Input
            id="r-cost"
            type="number"
            inputMode="numeric"
            min={1}
            required
            value={form.pointsCost}
            onChange={(e) => setForm((s) => ({ ...s, pointsCost: e.target.value }))}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="r-stock">{t("ptsadm_form_stock")}</Label>
          <Input
            id="r-stock"
            type="number"
            inputMode="numeric"
            min={0}
            value={form.stock}
            onChange={(e) => setForm((s) => ({ ...s, stock: e.target.value }))}
          />
          <span className="text-[11.5px] text-muted-foreground">{t("ptsadm_form_stockHint")}</span>
        </div>
      </div>

      <Button type="submit" disabled={pending} className="mt-1">
        {t("ptsadm_form_save")}
      </Button>
    </form>
  );
}
