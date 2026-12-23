"use client";

import { useEffect, useId, useRef, useState } from "react";
import { COUNTRIES, DEFAULT_COUNTRY } from "@/lib/countries";
import { CURRENCIES } from "@/lib/currency";
import { Flag } from "@/components/Flag";
import { useTr } from "@/components/LangProvider";
import { Icon } from "@/components/Icon";
import { inputCls } from "@/components/ui";

/** Liste déroulante de pays avec drapeaux. Envoie le code du pays dans un champ caché (`name`). */
export function CountrySelect({
  name = "country",
  defaultValue = DEFAULT_COUNTRY,
  disabled = false,
  currency,
}: {
  /** Devise enregistrée. Choisir un pays la remplace par la sienne; elle reste modifiable. */
  currency?: string;
  name?: string;
  defaultValue?: string;
  disabled?: boolean;
}) {
  const tr = useTr();
  const [value, setValue] = useState(COUNTRIES.some((c) => c.code === defaultValue) ? defaultValue : DEFAULT_COUNTRY);
  const [open, setOpen] = useState(false);
  const [money, setMoney] = useState(currency ?? COUNTRIES.find((c) => c.code === value)!.currency);
  const [search, setSearch] = useState("");
  const plain = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const label = (c: (typeof COUNTRIES)[number]) => (tr.lang === "en" ? c.en : c.name);
  const box = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={box}>
      <div className="relative">
      <input type="hidden" name={name} value={value} />
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((o) => !o)}
        className={`${inputCls} flex items-center gap-3 text-left`}
      >
        <Flag code={value} />
        <span className="min-w-0 flex-1 truncate">{label(COUNTRIES.find((c) => c.code === value)!)}</span>
        <Icon name="chevron-right" className={`h-4 w-4 text-ink-400 transition-transform ${open ? "-rotate-90" : "rotate-90"}`} />
      </button>
      {open ? (
        <ul
          id={listId}
          role="listbox"
          aria-label={tr("Pays")}
          className="absolute z-30 mt-1 max-h-72 w-full overflow-auto rounded-xl bg-white p-1 shadow-xl ring-1 ring-ink-900/10"
        >
          <li className="sticky top-0 bg-white pb-1">
            <input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.key === "Enter" && e.preventDefault()} placeholder={tr("Rechercher…")} aria-label={tr("Rechercher…")} className={inputCls} />
          </li>
          {COUNTRIES.filter((c) => plain(label(c)).includes(plain(search))).map((c) => {
            const selected = c.code === value;
            return (
              <li key={c.code} role="option" aria-selected={selected}>
                <button
                  type="button"
                  onClick={() => {
                    setValue(c.code);
                    if (c.code !== "XX") setMoney(c.currency);
                    setSearch("");
                    setOpen(false);
                  }}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-ink-50 ${
                    selected ? "bg-brand-50 font-semibold text-brand-800" : "text-ink-800"
                  }`}
                >
                  <Flag code={c.code} />
                  <span className="flex-1">{label(c)}</span>
                  {selected ? <Icon name="check" className="h-4 w-4 text-brand-600" /> : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
      </div>
      <label className="mt-3 block text-sm font-medium text-ink-700">
        {tr("Devise")}
        <select name="currency" value={money} onChange={(e) => setMoney(e.target.value)} disabled={disabled} className={`${inputCls} mt-1.5`}>
          {CURRENCIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
    </div>
  );
}
