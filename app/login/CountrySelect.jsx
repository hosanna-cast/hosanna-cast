"use client";
import { useEffect, useRef, useState } from "react";
import { useLocale, useT } from "@/lib/i18n/client";
import { findCountry, searchCountries, flagSrc } from "@/lib/countries";

const Flag = ({ code }) => <img src={flagSrc(code)} alt="" loading="lazy" className="h-4 w-[21px] shrink-0 rounded-sm" />;

// Menu déroulant des pays avec drapeaux (un <select> classique ne peut pas afficher d'images). On peut taper pour chercher.
export default function CountrySelect({ value, onChange, className, panelClass = "right-0 w-[calc(200%+0.75rem)]" }) {
  const t = useT();
  const locale = useLocale();
  const lang = locale === "en" ? "en" : "fr";
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const box = useRef(null);
  const button = useRef(null);
  const list = useRef(null);
  const items = searchCountries(q, locale);
  const current = findCountry(value);

  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);
  useEffect(() => { list.current?.children[sel]?.scrollIntoView({ block: "nearest" }); }, [sel]);

  const pick = (p) => { onChange(p.fr); setOpen(false); button.current?.focus(); };
  const keys = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setSel((i) => Math.min(i + 1, items.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setSel((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); if (items[sel]) pick(items[sel]); }
    else if (e.key === "Escape") { setOpen(false); button.current?.focus(); }
    else if (e.key === "Tab") setOpen(false);
  };

  return (
    <div ref={box} className="relative min-w-0">
      <button ref={button} type="button" aria-haspopup="listbox" aria-expanded={open}
        onClick={() => { setOpen((o) => !o); setQ(""); setSel(0); }}
        className={`${className} flex items-center gap-2 text-left`}>
        {current && <Flag code={current.code} />}
        <span className={`flex-1 truncate ${current ? "" : "text-neutral-400"}`}>{current ? current[lang] : t("login.country")}</span>
        <span aria-hidden className="text-neutral-400">▾</span>
      </button>
      {open && (
        <div className={`absolute ${panelClass} z-50 mt-1 rounded-lg border border-neutral-600 bg-neutral-800 p-1.5 shadow-xl`}>
          <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setSel(0); }} onKeyDown={keys}
            aria-label={t("login.country")} placeholder={t("login.countrySearch")} className={className} />
          <ul ref={list} role="listbox" className="mt-1 max-h-60 overflow-y-auto">
            {items.map((p, i) => (
              <li key={p.fr} role="option" aria-selected={i === sel} onClick={() => pick(p)} onMouseEnter={() => setSel(i)}
                className={`flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm ${i === sel ? "bg-neutral-700" : ""}`}>
                <Flag code={p.code} />{p[lang]}
              </li>
            ))}
          </ul>
          {!items.length && <p className="px-2 py-1.5 text-sm text-neutral-400">{t("login.countryNone")}</p>}
        </div>
      )}
    </div>
  );
}
