"use client";
import { Fragment, useState } from "react";
import { useRouter } from "next/navigation";
import { useT, useLocale } from "@/lib/i18n/client";
import { intlLocale } from "@/lib/i18n";
import { roleLabel } from "@/lib/roles";
import LangSwitch from "../LangSwitch";

export default function Dashboard({ rows, stats }) {
  const t = useT();
  const loc = intlLocale(useLocale());
  const [q, setQ] = useState("");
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
  const shown = rows.filter((r) => [r.name, r.city, r.country, ...r.members.map((m) => m.email)].join(" ").toLowerCase().includes(q.trim().toLowerCase()));
  const countries = Object.entries(rows.reduce((a, r) => { const k = r.country || t("sa.unknown"); a[k] = (a[k] || 0) + 1; return a; }, {})).sort((a, b) => b[1] - a[1]);
  const head = ["church", "users", "chants", "notes", "plans", "ads", "created", "last", "actions"];

  return (
    <main className="min-h-screen text-white p-4 sm:p-8 max-w-7xl mx-auto space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">{t("sa.title")}</h1>
        <div className="flex items-center gap-4">
          <a href="/control" className="text-sm text-neutral-300 underline">{t("sa.back")}</a>
          <LangSwitch />
        </div>
      </header>

      <dl className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-px overflow-hidden rounded-xl border border-neutral-700 bg-neutral-700">
        {Object.entries(stats).map(([k, n]) => (
          <div key={k} className="flex flex-col-reverse justify-end bg-neutral-900 p-3">
            <dt className="text-xs text-neutral-400">{t(`sa.${k}`)}</dt>
            <dd className="text-2xl font-semibold tabular-nums text-amber-300">{n}</dd>
          </div>
        ))}
      </dl>

      {countries.length > 0 && <p className="text-sm text-neutral-300">{t("sa.countries")} : {countries.map(([c, n]) => `${c} (${n})`).join(", ")}</p>}

      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("sa.search")} aria-label={t("sa.search")}
        className="w-full max-w-md rounded-lg bg-neutral-800 border border-neutral-700 px-3 py-2 text-sm outline-none focus:border-amber-400" />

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
                {[r.chants, r.notes, r.plans, r.ads].map((n, i) => <td key={i} className="px-3 py-2 tabular-nums">{n}</td>)}
                <td className="px-3 py-2 whitespace-nowrap">{day(r.created)}</td>
                <td className="px-3 py-2 whitespace-nowrap">{day(r.last)}{r.quiet && <div className="text-xs text-amber-300">{t("sa.quiet")}</div>}</td>
                <td className="px-3 py-1 whitespace-nowrap">
                  {act("👁️", t("sa.details"), () => setOpen(open === r.id ? null : r.id))}
                  {r.disabled
                    ? act("▶️", t("sa.enable"), () => start(r, "enable"))
                    : act("⏸️", t("sa.disable"), () => start(r, "disable"), r.protected)}
                  {act("🗑️", t("sa.delete"), () => start(r, "delete"), r.protected)}
                </td>
              </tr>
              {open === r.id && (
                <tr className="bg-neutral-800/50">
                  <td colSpan={head.length} className="px-3 py-3">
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
