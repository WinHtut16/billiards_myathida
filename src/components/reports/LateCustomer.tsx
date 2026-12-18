"use client";

import { useState, useTransition } from "react";
import { UserRound } from "lucide-react";
import { toast } from "sonner";
import { findCustomer } from "@/app/actions/points";
import { setSessionCustomer } from "@/app/actions/sessions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { fill } from "@/lib/i18n/fill";
import {
  mapPointRule,
  maskPhone,
  pointsAreOn,
  pointsFor,
  withinLateWindow,
  type PointRule,
  type SessionCustomer,
} from "@/lib/points";
import type { Session } from "@/lib/types/database";

/**
 * The customer on a FINISHED session, in its receipt. Admins may add a
 * missing one for 7 days; changing, removing, or adding later is the
 * superadmin's. billiards.set_session_customer() enforces all of it - this
 * only avoids offering a button that would be refused.
 *
 * Finding and adding are two steps on purpose: an admin cannot undo a wrong
 * customer here, so they see the name before any points move.
 */
export function LateCustomer({
  session,
  isSuperadmin,
  pointRule,
  onChanged,
}: {
  session: Session;
  isSuperadmin: boolean;
  pointRule: PointRule | null;
  onChanged?: (session: Session) => void;
}) {
  const { t } = useLang();
  const [step, setStep] = useState<"view" | "change" | "remove">("view");
  const [phone, setPhone] = useState("");
  const [found, setFound] = useState<SessionCustomer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const on = pointsAreOn(pointRule);
  const attached = !!session.customer_id;
  const name = session.customer_name ?? "";
  const earned = pointsFor(session.billed_minutes ?? 0, mapPointRule(session.points_rule));
  const open = isSuperadmin || withinLateWindow(session.ended_at ?? session.paid_at);

  function reset() {
    setStep("view");
    setFound(null);
    setError(null);
  }

  function find() {
    start(async () => {
      const r = await findCustomer(phone);
      setError(r.error ?? null);
      setFound(r.customer ?? null);
    });
  }

  function save(value: string | null) {
    start(async () => {
      const r = await setSessionCustomer(session.id, value);
      if (r.error) {
        setError(r.error);
        return;
      }
      toast.success(
        r.customer ? fill(t("pts_late_added"), { name: r.customer.name, p: r.points ?? 0 }) : t("pts_late_removed")
      );
      reset();
      setPhone("");
      onChanged?.({
        ...session,
        customer_id: r.customer?.id ?? null,
        customer_name: r.customer?.name ?? null,
        customer_phone: r.customer?.phone ?? null,
        // The database froze today's rule if this session had none yet.
        points_rule:
          session.points_rule ??
          (r.customer && pointRule
            ? {
                block_minutes: pointRule.blockMinutes,
                points_per_block: pointRule.pointsPerBlock,
                is_active: pointRule.isActive,
              }
            : null),
      });
    });
  }

  return (
    <div className="border-t border-border pt-3 flex flex-col gap-2">
      <div className="text-[13px] font-semibold text-foreground">{t("pts_customer")}</div>

      {attached && (
        <div className="flex items-center gap-2 text-[13px]">
          <UserRound className="size-4 text-primary flex-none" />
          <span className="font-semibold truncate">{name}</span>
          <span className="text-[12px] text-muted-foreground font-mono flex-none">
            {maskPhone(session.customer_phone ?? "")}
          </span>
          <span className="ml-auto font-semibold flex-none">{fill(t("pts_session_points"), { p: earned })}</span>
        </div>
      )}

      {attached && isSuperadmin && step === "view" && (
        <div className="flex flex-wrap gap-2">
          {on && (
            <Button type="button" variant="outline" size="sm" onClick={() => setStep("change")}>
              {t("pts_late_change")}
            </Button>
          )}
          <Button type="button" variant="outline" size="sm" onClick={() => setStep("remove")} className="text-destructive">
            {t("pts_remove")}
          </Button>
        </div>
      )}

      {attached && step === "remove" && (
        <>
          <p className="text-[12.5px] m-0">{fill(t("pts_late_remove_confirm"), { name, p: earned })}</p>
          <div className="flex gap-2">
            <Button type="button" variant="destructive" size="sm" disabled={pending} onClick={() => save(null)}>
              {t("pts_remove")}
            </Button>
            <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={reset}>
              {t("pts_late_cancel")}
            </Button>
          </div>
        </>
      )}

      {!attached && !on && <p className="text-[12.5px] text-muted-foreground m-0">{t("pts_off")}</p>}
      {!attached && on && !open && <p className="text-[12.5px] text-muted-foreground m-0">{t("pts_late_expired")}</p>}

      {on && open && !found && (!attached || step === "change") && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (phone.trim()) find();
          }}
        >
          <div className="flex gap-2">
            <Input
              type="tel"
              inputMode="tel"
              autoComplete="off"
              aria-label={t("pts_record_phone")}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={t("pts_phone_ph")}
              aria-invalid={!!error}
              className="flex-1 min-w-0 font-mono"
            />
            <Button type="submit" disabled={pending || phone.trim() === ""}>
              {t("pts_find")}
            </Button>
            {attached && (
              <Button type="button" variant="ghost" disabled={pending} onClick={reset}>
                {t("pts_late_cancel")}
              </Button>
            )}
          </div>
          {!error && !attached && (
            <p className="text-[12px] text-muted-foreground mt-2 mb-0">{t("pts_late_hint")}</p>
          )}
        </form>
      )}

      {found && (
        <>
          <p className="text-[13.5px] font-semibold m-0">
            {fill(t("pts_late_confirm"), { name: found.name })}{" "}
            <span className="text-[12px] font-normal text-muted-foreground font-mono">{maskPhone(found.phone)}</span>
          </p>
          <p className="text-[12px] text-warning m-0">{t("pts_late_warn")}</p>
          <div className="flex gap-2">
            <Button type="button" disabled={pending} onClick={() => save(found.phone)}>
              {t("pts_late_yes")}
            </Button>
            <Button type="button" variant="ghost" disabled={pending} onClick={reset}>
              {t("pts_late_cancel")}
            </Button>
          </div>
        </>
      )}

      {error && <p role="alert" className="text-[12px] text-destructive m-0">{error}</p>}
    </div>
  );
}
