"use client";

import { useState, useTransition } from "react";
import { Star, UserRound, X } from "lucide-react";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { fill } from "@/lib/i18n/fill";
import { setSessionCustomer } from "@/app/actions/sessions";
import { maskPhone, type PointRule, type SessionCustomer } from "@/lib/points";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/**
 * Who earns points for this table: a REGISTERED customer, found by exact
 * phone. One shared account covers futsal, the game shop and billiards; each
 * business keeps its own points.
 *
 * No local copy of the customer: the action revalidates this page, so the
 * prop is always what the database holds (useAutoRefresh also picks up a
 * change made from the other phone at the counter).
 */
export function CustomerField({
  sessionId,
  customer,
  pointRule,
}: {
  sessionId: string;
  customer: SessionCustomer | null;
  pointRule: PointRule | null;
}) {
  const { t } = useLang();
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submit = (value: string | null) =>
    start(async () => {
      const result = await setSessionCustomer(sessionId, value);
      if (result.error) {
        setError(result.error);
        return;
      }
      setError(null);
      setPhone("");
    });

  const on = !!pointRule && pointRule.isActive && pointRule.pointsPerBlock > 0;

  return (
    <div className="bg-card border border-border rounded-2xl p-4.5">
      <div className="text-[15px] font-bold mb-3">{t("pts_customer")}</div>

      {customer ? (
        <div className="flex items-center justify-between gap-2 border border-border rounded-xl px-3 py-2.5">
          <span className="flex items-center gap-2 min-w-0">
            <UserRound className="size-4 text-primary flex-none" />
            <span className="text-[14px] font-semibold truncate">{customer.name}</span>
            <span className="text-[12px] text-muted-foreground font-mono flex-none">{maskPhone(customer.phone)}</span>
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => submit(null)}
            disabled={pending}
            aria-label={t("pts_remove")}
          >
            <X />
          </Button>
        </div>
      ) : (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (phone.trim()) submit(phone);
          }}
        >
          <Input
            type="tel"
            inputMode="tel"
            autoComplete="off"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder={t("pts_phone_ph")}
            aria-invalid={!!error}
            className="flex-1 min-w-0 font-mono"
          />
          <Button type="submit" variant="outline" disabled={pending || phone.trim() === ""}>
            {t("pts_add")}
          </Button>
        </form>
      )}

      {error ? (
        <p className="text-[12px] text-destructive mt-2 mb-0">{error}</p>
      ) : (
        <p className="flex items-center gap-1.5 text-[12px] text-muted-foreground mt-2 mb-0">
          <Star className="size-3.5 flex-none" />
          {on
            ? fill(t("pts_earn_hint"), { p: pointRule!.pointsPerBlock, m: pointRule!.blockMinutes })
            : t("pts_off")}
        </p>
      )}
    </div>
  );
}
