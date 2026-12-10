"use client";
import { useEffect, useRef, useState } from "react";
import { useLocale, useT } from "@/lib/i18n/client";
import { PAYS_DATA, searchCountries, flagSrc, dialOf } from "@/lib/countries";

const Flag = ({ code }) => <img src={flagSrc(code)} alt="" loading="lazy" className="h-4 w-[21px] shrink-0 rounded-sm" />;

// Numéro de téléphone : indicatif du pays (drapeau + « +230 », modifiable, avec recherche) puis le numéro.
// cc = nom français du pays choisi (comme CountrySelect), num = numéro saisi.
export default function PhoneInput({ cc, onCc, num, onNum, placeholder, className }) {
  const t = useT();
  const locale = useLocale();
  const lang = locale === "en" ? "en" : "fr";
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const box = useRef(null);
  const button = useRef(null);
  const list = useRef(null);
  const nq = q.replace(/^\+/, "").trim();
  const items = /^\d+$/.test(nq)
    ? PAYS_DATA.filter((p) => dialOf(p.code).startsWith(nq)).sort((a, b) => a[lang].localeCompare(b[lang], lang))
    : searchCountries(q, locale);
  const current = PAYS_DATA.find((p) => p.fr === cc) || null;
  const typedOwn = (num || "").trim().startsWith("+") || (num || "").trim().startsWith("00");

  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);
  useEffect(() => { list.current?.children[sel]?.scrollIntoView({ block: "nearest" }); }, [sel]);

  const pick = (p) => { onCc(p.fr); setOpen(false); button.current?.focus(); };
  const keys = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setSel((i) => Math.min(i + 1, items.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setSel((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); if (items[sel]) pick(items[sel]); }
    else if (e.key === "Escape") { setOpen(false); button.current?.focus(); }
    else if (e.key === "Tab") setOpen(false);
  };

  return (
    <div ref={box} className="relative flex gap-2">
      <button ref={button} type="button" aria-haspopup="listbox" aria-expanded={open} title={t("admin.waPrefix")}
        onClick={() => { setOpen((o) => !o); setQ(""); setSel(0); }}
        className={`${className} !w-auto shrink-0 flex items-center gap-1.5 ${typedOwn ? "opacity-40" : ""}`}>
        {current ? <Flag code={current.code} /> : <span className="text-neutral-400">🌐</span>}
        <span className="tabular-nums">{current ? `+${dialOf(current.code)}` : "+"}</span>
        <span aria-hidden className="text-neutral-400">▾</span>
      </button>
      <input value={num} onChange={(e) => onNum(e.target.value)} inputMode="tel" autoComplete="tel-national" placeholder={placeholder} className={`${className} min-w-0 flex-1`} />
      {open && (
        <div className="absolute left-0 top-full z-50 mt-1 w-72 max-w-full rounded-lg border border-neutral-600 bg-neutral-800 p-1.5 shadow-xl">
          <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setSel(0); }} onKeyDown={keys}
            aria-label={t("admin.waPrefix")} placeholder={t("login.countrySearch")} className={className} />
          <ul ref={list} role="listbox" className="mt-1 max-h-60 overflow-y-auto">
            {items.map((p, i) => (
              <li key={p.fr} role="option" aria-selected={i === sel} onClick={() => pick(p)} onMouseEnter={() => setSel(i)}
                className={`flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm ${i === sel ? "bg-neutral-700" : ""}`}>
                <Flag code={p.code} /><span className="flex-1 truncate">{p[lang]}</span><span className="text-neutral-400 tabular-nums">+{dialOf(p.code)}</span>
              </li>
            ))}
          </ul>
          {!items.length && <p className="px-2 py-1.5 text-sm text-neutral-400">{t("login.countryNone")}</p>}
        </div>
      )}
    </div>
  );
}
