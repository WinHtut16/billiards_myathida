"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { findCustomer } from "@/app/actions/points";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLang } from "@/lib/i18n/LanguageProvider";
import { cn } from "@/lib/utils";

/**
 * Opens any registered customer by full phone number. The list below only
 * holds customers who already have points here, so this is how staff reach a
 * new customer, or one who only has an account from futsal or the game shop.
 */
export function FindCustomer() {
  const { t } = useLang();
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <form
      className="bg-card border border-border rounded-[14px] p-4 max-w-[460px]"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await findCustomer(phone);
          if (r.error || !r.customer) {
            setError(r.error ?? null);
            return;
          }
          setError(null);
          router.push(`/points/customers/${r.customer.id}`);
        });
      }}
    >
      <label htmlFor="find-customer" className="block text-[13.5px] font-semibold mb-2">
        {t("ptsadm_find_title")}
      </label>
      <div className="flex gap-2">
        <Input
          id="find-customer"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder={t("pts_phone_ph")}
          aria-invalid={!!error}
          className="flex-1 min-w-0 font-mono"
        />
        <Button type="submit" disabled={pending || phone.trim() === ""}>
          {t("ptsadm_find_open")}
        </Button>
      </div>
      <p role={error ? "alert" : undefined} className={cn("text-[12px] mt-2 mb-0", error ? "text-destructive" : "text-muted-foreground")}>
        {error ?? t("ptsadm_find_hint")}
      </p>
    </form>
  );
}
