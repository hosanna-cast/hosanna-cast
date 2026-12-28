"use client";
import { useState } from "react";
import { useT, useLocale } from "@/lib/i18n/client";
import { intlLocale } from "@/lib/i18n";
import { roleLabel } from "@/lib/roles";
import LangSwitch from "../LangSwitch";

export default function Dashboard({ rows, stats }) {
  const t = useT();
  const loc = intlLocale(useLocale());
  const [q, setQ] = useState("");
  const day = (iso) => (iso ? new Date(iso).toLocaleDateString(loc, { day: "2-digit", month: "short", year: "numeric" }) : t("sa.never"));
  const shown = rows.filter((r) => [r.name, r.city, r.country, r.admin, r.email].join(" ").toLowerCase().includes(q.trim().toLowerCase()));
  const countries = Object.entries(rows.reduce((a, r) => { const k = r.country || t("sa.unknown"); a[k] = (a[k] || 0) + 1; return a; }, {})).sort((a, b) => b[1] - a[1]);
  const head = ["church", "admin", "users", "chants", "notes", "plans", "ads", "created", "last"];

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

      <div className="overflow-x-auto rounded-xl border border-neutral-700 bg-neutral-900">
        <table className="w-full text-sm text-left">
          <thead className="text-xs text-neutral-400">
            <tr>{head.map((h) => <th key={h} className="px-3 py-2 font-medium whitespace-nowrap">{t(`sa.${h}`)}</th>)}</tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id} className="border-t border-neutral-800 align-top">
                <td className="px-3 py-2"><div className="font-medium">{r.name}</div><div className="text-xs text-neutral-400">{[r.city, r.country].filter(Boolean).join(", ")}</div></td>
                <td className="px-3 py-2"><div>{r.admin}</div><div className="text-xs text-neutral-400">{r.email}</div><div className="text-xs text-neutral-400">{r.phone}</div></td>
                <td className="px-3 py-2"><div className="tabular-nums">{r.users}</div><div className="text-xs text-neutral-400">{Object.entries(r.roles).map(([k, n]) => `${roleLabel(t, k)} ${n}`).join(", ")}</div></td>
                {[r.chants, r.notes, r.plans, r.ads].map((n, i) => <td key={i} className="px-3 py-2 tabular-nums">{n}</td>)}
                <td className="px-3 py-2 whitespace-nowrap">{day(r.created)}</td>
                <td className="px-3 py-2 whitespace-nowrap">{day(r.last)}{r.quiet && <div className="text-xs text-amber-300">{t("sa.quiet")}</div>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!shown.length && <p className="p-4 text-sm text-neutral-400">{t("sa.none")}</p>}
      </div>
      <p className="text-xs text-neutral-400">{t("sa.note")}</p>
    </main>
  );
}
