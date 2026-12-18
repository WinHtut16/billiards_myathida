"use client";

import { useState, useTransition } from "react";
import { Star, UserRound, X } from "lucide-react";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { fill } from "@/lib/i18n/fill";
import { setSessionCustomer } from "@/app/actions/sessions";
import { maskPhone, pointsAreOn, type PointRule, type SessionCustomer } from "@/lib/points";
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
  remind = false,
  initialPhone = "",
  onDraftChange,
}: {
  sessionId: string;
  customer: SessionCustomer | null;
  pointRule: PointRule | null;
  /** Taking payment: point out that nobody has been added yet. */
  remind?: boolean;
  /** A number already typed on the session screen but not added. */
  initialPhone?: string;
  /** The number typed so far, so checkout can save one staff forgot to Add. */
  onDraftChange?: (phone: string) => void;
}) {
  const { t } = useLang();
  const [phone, setPhone] = useState(initialPhone);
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
      onDraftChange?.("");
    });

  const on = pointsAreOn(pointRule);

  return (
    <div className="bg-card border border-border rounded-2xl p-4.5">
      <div className="text-[15px] font-bold mb-3">{t("pts_customer")}</div>

      {remind && on && !customer && (
        <p className="rounded-xl bg-warning-foreground text-warning px-3.5 py-2.5 text-[12.5px] font-semibold mt-0 mb-2.5">
          {t("pts_remind")}
        </p>
      )}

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
            onChange={(e) => {
              setPhone(e.target.value);
              onDraftChange?.(e.target.value);
            }}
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
