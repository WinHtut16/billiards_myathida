"use client";

import { formatMoney } from "@/lib/format";
import type { Lang } from "@/lib/i18n/dictionary";

interface Props {
  active?: boolean;
  label?: string | number;
  lang: Lang;
  payload?: { value?: number; name?: string; color?: string }[];
}

/** Shared Recharts tooltip content, styled to match the app's card/border tokens instead of Recharts' default box. */
export function ChartTooltip({ active, label, lang, payload }: Props) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="bg-popover border border-border rounded-[10px] px-3 py-2 shadow-sm text-[12.5px]">
      {label !== undefined && <div className="font-semibold mb-1">{label}</div>}
      <div className="flex flex-col gap-0.5">
        {payload.map((p, i) => (
          <div key={i} className="flex items-center gap-2">
            {p.color && <span className="w-2 h-2 rounded-full flex-none" style={{ background: p.color }} />}
            {p.name && <span className="text-muted-foreground">{p.name}</span>}
            <span className="font-semibold font-mono ml-auto">{formatMoney(p.value ?? 0, lang)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
