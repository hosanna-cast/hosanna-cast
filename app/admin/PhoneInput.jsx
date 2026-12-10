"use client";
import { useEffect, useRef, useState } from "react";
import { useLocale, useT } from "@/lib/i18n/client";
import { PAYS_DATA, searchCountries, flagSrc, dialOf, splitPhone } from "@/lib/countries";

const Flag = ({ code }) => <img src={flagSrc(code || "xx")} alt="" loading="lazy" className="h-4 w-[21px] shrink-0 rounded-sm" />;

// Téléphone : l'indicatif est DANS le champ (« +230 5712 3456 ») et se modifie à la main (indicatif absent de la liste).
// Le drapeau à gauche suit l'indicatif tapé ; un clic ouvre la liste des pays pour remplacer l'indicatif rapidement.
export default function PhoneInput({ value, onChange, placeholder, required }) {
  const t = useT();
  const locale = useLocale();
  const lang = locale === "en" ? "en" : "fr";
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const [prefer, setPrefer] = useState(null);   // pays choisi quand deux pays partagent l'indicatif (+1, +230)
  const box = useRef(null);
  const input = useRef(null);
  const list = useRef(null);
  const nq = q.replace(/^\+/, "").trim();
  const items = /^\d+$/.test(nq)
    ? PAYS_DATA.filter((p) => dialOf(p.code).startsWith(nq)).sort((a, b) => a[lang].localeCompare(b[lang], lang))
    : searchCountries(q, locale);
  const { code } = splitPhone(value, prefer);

  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", away);
    return () => document.removeEventListener("mousedown", away);
  }, [open]);
  useEffect(() => { list.current?.children[sel]?.scrollIntoView({ block: "nearest" }); }, [sel]);

  const pick = (p) => {
    const { rest } = splitPhone(value);
    const other = p.code === "xx";
    const next = other ? `+${rest ? " " + rest : ""}` : `+${dialOf(p.code)} ${rest}`;
    setPrefer(other ? null : p.code);
    onChange(next);
    setOpen(false);
    // « Autre » : curseur juste après le « + » pour taper l'indicatif ; sinon à la fin
    requestAnimationFrame(() => { const el = input.current; if (!el) return; el.focus(); const at = other ? 1 : next.length; el.setSelectionRange(at, at); });
  };
  const keys = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setSel((i) => Math.min(i + 1, items.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setSel((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter") { e.preventDefault(); if (items[sel]) pick(items[sel]); }
    else if (e.key === "Escape") { setOpen(false); input.current?.focus(); }
    else if (e.key === "Tab") setOpen(false);
  };

  return (
    <div ref={box} className="relative">
      <div className="flex items-center rounded-lg bg-neutral-900 border border-neutral-600 focus-within:border-amber-400 text-sm">
        <button type="button" aria-haspopup="listbox" aria-expanded={open} title={t("admin.waPrefix")} aria-label={t("admin.waPrefix")}
          onClick={() => { setOpen((o) => !o); setQ(""); setSel(0); }}
          className="flex shrink-0 items-center gap-1 self-stretch rounded-l-lg border-r border-neutral-700 pl-3 pr-2 hover:bg-neutral-800">
          <Flag code={code} /><span aria-hidden className="text-neutral-400 text-xs">▾</span>
        </button>
        <input ref={input} value={value} onChange={(e) => onChange(e.target.value)} type="tel" inputMode="tel" autoComplete="tel" required={required}
          placeholder={placeholder} className="min-w-0 flex-1 bg-transparent px-3 py-2 outline-none tabular-nums" />
      </div>
      {open && (
        <div className="absolute left-0 top-full z-50 mt-1 w-72 max-w-full rounded-lg border border-neutral-600 bg-neutral-800 p-1.5 shadow-xl">
          <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setSel(0); }} onKeyDown={keys}
            aria-label={t("admin.waPrefix")} placeholder={t("login.countrySearch")}
            className="w-full rounded-lg bg-neutral-900 border border-neutral-600 px-3 py-2 text-sm outline-none focus:border-amber-400" />
          <ul ref={list} role="listbox" className="mt-1 max-h-60 overflow-y-auto">
            {items.map((p, i) => (
              <li key={p.fr} role="option" aria-selected={i === sel} onClick={() => pick(p)} onMouseEnter={() => setSel(i)}
                className={`flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 text-sm ${i === sel ? "bg-neutral-700" : ""}`}>
                <Flag code={p.code} /><span className="flex-1 truncate">{p[lang]}</span>
                <span className="text-neutral-400 tabular-nums">{dialOf(p.code) ? `+${dialOf(p.code)}` : t("admin.phoneManual")}</span>
              </li>
            ))}
          </ul>
          {!items.length && <p className="px-2 py-1.5 text-sm text-neutral-400">{t("login.countryNone")}</p>}
        </div>
      )}
    </div>
  );
}
