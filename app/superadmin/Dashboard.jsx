"use client";
import { Fragment, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useT, useLocale } from "@/lib/i18n/client";
import { intlLocale } from "@/lib/i18n";
import { roleLabel } from "@/lib/roles";
import LangSwitch from "../LangSwitch";
import { findCountry, flagSrc } from "@/lib/countries";

const Flag = ({ name }) => <img src={flagSrc(findCountry(name)?.code || "xx")} alt="" className="h-4 w-[21px] shrink-0 rounded-sm" />;

// Menu des pays avec drapeau et nombre d'églises (un <select> ne peut pas afficher d'images). value null = tous les pays.
function CountryMenu({ rows, value, onChange }) {
  const t = useT();
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  const label = (c) => (c === null ? t("sa.allCountries") : !c ? t("sa.unknown") : findCountry(c)?.[locale === "en" ? "en" : "fr"] || c);
  const counts = rows.reduce((a, r) => a.set(r.country, (a.get(r.country) || 0) + 1), new Map());
  const list = [[null, rows.length], ...[...counts].sort((a, b) => b[1] - a[1] || label(a[0]).localeCompare(label(b[0])))];
  const line = (c, n) => (
    <>
      {c !== null && <Flag name={c} />}
      <span className="flex-1 truncate">{label(c)}</span>
      <span className="tabular-nums text-neutral-400">{n}</span>
    </>
  );

  return (
    <div ref={box} className="relative w-full sm:w-72">
      <button type="button" aria-expanded={open} aria-label={t("sa.countries")} onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-2 rounded-lg bg-neutral-800 border border-neutral-700 px-3 py-2 text-left text-sm">
        {line(value, value === null ? rows.length : counts.get(value) || 0)}
        <span aria-hidden className="text-neutral-400">▾</span>
      </button>
      {open && (
        <ul className="absolute z-40 mt-1 w-full max-h-72 overflow-y-auto rounded-lg border border-neutral-600 bg-neutral-800 p-1.5 shadow-xl">
          {list.map(([c, n]) => (
            <li key={String(c)}>
              <button type="button" aria-current={c === value} onClick={() => { onChange(c); setOpen(false); }}
                className={`w-full flex items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm hover:bg-neutral-700 ${c === value ? "bg-neutral-700" : ""}`}>
                {line(c, n)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function Dashboard({ rows, stats }) {
  const t = useT();
  const loc = intlLocale(useLocale());
  const [q, setQ] = useState("");
  const [country, setCountry] = useState(null);
  const router = useRouter();
  const [open, setOpen] = useState(null);       // église dont on voit les détails
  const [ask, setAsk] = useState(null);         // { row, action } en attente de confirmation
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const start = (row, action) => { setAsk({ row, action }); setTyped(""); setMsg(""); };
  const run = async () => {
    setBusy(true); setMsg("");
    try {
      const res = await fetch("/api/superadmin/church", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: ask.row.id, action: ask.action, confirm: typed }) });
      const out = await res.json();
      if (!res.ok) setMsg(out.error);
      else { setAsk(null); setMsg(out.warning || ""); router.refresh(); }
    } catch (e) { setMsg(e.message); }
    setBusy(false);
  };
  const act = (icon, label, onClick, off) => (
    <button type="button" onClick={onClick} disabled={off} title={off ? t("sa.protected") : label} aria-label={label}
      className="rounded-md p-1.5 text-base hover:bg-neutral-700 disabled:opacity-30">{icon}</button>
  );
  const day = (iso) => (iso ? new Date(iso).toLocaleDateString(loc, { day: "2-digit", month: "short", year: "numeric" }) : t("sa.never"));
  const shown = rows.filter((r) => (country === null || r.country === country) && [r.name, r.city, r.country, ...r.members.map((m) => m.email)].join(" ").toLowerCase().includes(q.trim().toLowerCase()));
  const total = (k) => rows.reduce((n, r) => n + r[k], 0);
  const cards = { ...stats, chants: total("chants"), notes: total("notes"), plans: total("plans"), ads: total("ads") };
  const head = ["church", "users", "created", "last", "actions"];

  return (
    <main className="min-h-screen text-white p-4 sm:p-8 max-w-7xl mx-auto space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t("sa.title")}</h1>
        <div className="flex items-center gap-4">
          <a href="/control" className="text-sm text-neutral-300 underline">{t("sa.back")}</a>
          <LangSwitch />
        </div>
      </header>

      <dl className="flex flex-wrap gap-px overflow-hidden rounded-xl border border-neutral-700 bg-neutral-700">
        {Object.entries(cards).map(([k, n]) => (
          <div key={k} className="flex flex-1 basis-24 flex-col-reverse justify-end bg-neutral-900 p-3">
            <dt className="text-xs text-neutral-400">{t(`sa.${k}`)}</dt>
            <dd className="text-2xl font-semibold tabular-nums text-amber-300">{n}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap gap-3">
      <CountryMenu rows={rows} value={country} onChange={setCountry} />

      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("sa.search")} aria-label={t("sa.search")}
        className="w-full max-w-md rounded-lg bg-neutral-800 border border-neutral-700 px-3 py-2 text-sm outline-none focus:border-amber-400" />
      </div>

      {msg && !ask && <p role="status" className="text-sm text-amber-300">{msg}</p>}

      {ask && (
        <div role="dialog" aria-modal="true" aria-labelledby="sa-ask" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md space-y-3 rounded-xl border border-neutral-600 bg-neutral-900 p-5">
            <h2 id="sa-ask" className="text-lg font-semibold">{t(`sa.${ask.action}`)} : {ask.row.name}</h2>
            <p className="text-sm text-neutral-300">{t(`sa.${ask.action}Ask`, { n: ask.row.users })}</p>
            {ask.action === "delete" && (
              <input autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={ask.row.name} aria-label={t("sa.deleteAsk", { n: ask.row.users })}
                className="w-full rounded-lg bg-neutral-800 border border-neutral-700 px-3 py-2 text-sm outline-none focus:border-red-400" />
            )}
            {msg && <p className="text-sm text-amber-300">{msg}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => { setAsk(null); setMsg(""); }} disabled={busy} className="rounded-lg border border-neutral-600 px-4 py-2 text-sm">{t("sa.cancel")}</button>
              <button type="button" onClick={run} disabled={busy || (ask.action === "delete" && typed.trim() !== ask.row.name.trim())}
                className={`rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-40 ${ask.action === "delete" ? "bg-red-600" : "bg-amber-400 text-black"}`}>{busy ? "…" : t(`sa.${ask.action}`)}</button>
            </div>
          </div>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-neutral-700 bg-neutral-900">
        <table className="w-full text-sm text-left">
          <thead className="text-xs text-neutral-400">
            <tr>{head.map((h) => <th key={h} className="px-3 py-2 font-medium whitespace-nowrap">{t(`sa.${h}`)}</th>)}</tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <Fragment key={r.id}>
              <tr className="border-t border-neutral-800 align-top">
                <td className="px-3 py-2"><div className="font-medium">{r.name}</div>{r.disabled && <div className="text-xs text-red-400">{t("sa.disabled")}</div>}<div className="text-xs text-neutral-400">{[r.city, r.country].filter(Boolean).join(", ")}</div></td>
                <td className="px-3 py-2"><div className="tabular-nums">{r.users}</div><div className="text-xs text-neutral-400">{Object.entries(r.roles).map(([k, n]) => `${roleLabel(t, k)} ${n}`).join(", ")}</div></td>
                <td className="px-3 py-2 whitespace-nowrap">{day(r.created)}</td>
                <td className="px-3 py-2 whitespace-nowrap">{day(r.last)}{r.quiet && <div className="text-xs text-amber-300">{t("sa.quiet")}</div>}</td>
                <td className="px-3 py-1 whitespace-nowrap">
                  {act("🔍", t("sa.details"), () => setOpen(open === r.id ? null : r.id))}
                  {r.disabled
                    ? act("▶️", t("sa.enable"), () => start(r, "enable"))
                    : act("⏸️", t("sa.disable"), () => start(r, "disable"), r.protected)}
                  {act("🗑️", t("sa.delete"), () => start(r, "delete"), r.protected)}
                </td>
              </tr>
              {open === r.id && (
                <tr className="bg-neutral-800/50">
                  <td colSpan={head.length} className="px-3 py-3">
                    <p className="mb-2 text-neutral-300">{["chants", "notes", "plans", "ads"].map((k) => `${t(`sa.${k}`)} : ${r[k]}`).join(", ")}</p>
                    <ul className="space-y-1">
                      {r.members.map((m) => (
                        <li key={m.id}>{m.email} <span className="text-neutral-400">({[roleLabel(t, m.role), m.phone, `${t("sa.last")} : ${day(m.last)}`].filter(Boolean).join(", ")})</span></li>
                      ))}
                    </ul>
                  </td>
                </tr>
              )}
              </Fragment>
            ))}
          </tbody>
        </table>
        {!shown.length && <p className="p-4 text-sm text-neutral-400">{t("sa.none")}</p>}
      </div>
      <p className="text-xs text-neutral-400">{t("sa.note")}</p>
    </main>
  );
}
