"use client";

import { useLang } from "@/lib/i18n/LanguageProvider";
import type { DictKey } from "@/lib/i18n/dictionary";

const MONTH_KEYS: DictKey[] = [
  "month_jan",
  "month_feb",
  "month_mar",
  "month_apr",
  "month_may",
  "month_jun",
  "month_jul",
  "month_aug",
  "month_sep",
  "month_oct",
  "month_nov",
  "month_dec",
];

const YEARS_BACK = 5;

export function MonthYearSelect({
  month,
  year,
  onChange,
}: {
  month: number;
  year: number;
  onChange: (month: number, year: number) => void;
}) {
  const { t } = useLang();
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: YEARS_BACK + 1 }, (_, i) => currentYear - i);

  return (
    <div className="flex gap-1.5">
      <select
        value={month}
        onChange={(e) => onChange(Number(e.target.value), year)}
        className="border border-input rounded-[9px] px-2.5 py-1.5 text-[13px] bg-card"
      >
        {MONTH_KEYS.map((key, i) => (
          <option key={key} value={i + 1}>
            {t(key)}
          </option>
        ))}
      </select>
      <select
        value={year}
        onChange={(e) => onChange(month, Number(e.target.value))}
        className="border border-input rounded-[9px] px-2.5 py-1.5 text-[13px] bg-card"
      >
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </select>
    </div>
  );
}
