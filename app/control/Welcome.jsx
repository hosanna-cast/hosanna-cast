"use client";
import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useT } from "@/lib/i18n/client";
import { roleLabel } from "@/lib/roles";
import LangSwitch from "../LangSwitch";

// Page de bienvenue par rôle : affiché à la première connexion (et si le rôle change).
// Pour le revoir : window.dispatchEvent(new Event("hc:welcome"))
const KNOWN = ["admin", "assistant", "orateur", "standard", "annonces"];

export default function Welcome({ church }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const dialog = useRef(null);
  const role = KNOWN.includes(church.role) ? church.role : "standard";

  useEffect(() => {
    const replay = () => setOpen(true);
    window.addEventListener("hc:welcome", replay);
    createClient().from("profiles").select("onboarding_role").eq("user_id", church.userId).maybeSingle()
      .then(({ data, error }) => { if (!error && data?.onboarding_role !== role) setOpen(true); });
    return () => window.removeEventListener("hc:welcome", replay);
  }, [church.userId, role]);

  useEffect(() => { if (open) dialog.current?.focus(); }, [open]);

  if (!open) return null;
  const close = async () => {
    setOpen(false);
    try { await createClient().rpc("set_my_onboarding", { seen: role }); } catch {}
  };
  const name = [church.firstName, church.lastName].filter(Boolean).join(" ");
  const rows = [["wel.church", church.name], ["wel.role", roleLabel(t, role)], ["wel.email", church.email]];
  const row = "flex items-center justify-between gap-3 py-2 border-b border-neutral-700 text-sm";

  return (
    <div className="fixed inset-0 z-[100] flex bg-black/80 p-3 overflow-y-auto">
      <div ref={dialog} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="wel-title"
        onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Escape") close(); }}
        className="m-auto w-full max-w-xl rounded-2xl bg-neutral-800 text-white border-t-[6px] border-amber-400 p-6 sm:p-10 space-y-4 outline-none shadow-2xl">
        <div className="flex items-center gap-3">
          <img src="/logo-96.png" alt="" className="h-10 w-10" />
          <span className="text-xl font-semibold">Hosanna <span className="text-amber-400">Cast</span></span>
        </div>
        <h2 id="wel-title" className="text-2xl font-semibold leading-snug break-words">{name ? t("wel.title", { name }) : t("wel.titleNoName")}</h2>
        <p className="text-neutral-300 leading-relaxed">{t("wel.intro")}</p>
        <p className="text-neutral-300 leading-relaxed">{t(`wel.${role}.text`)}</p>
        <p className="text-lg font-semibold text-amber-400">{t("wel.motto")}</p>
        <dl>
          {rows.map(([k, v]) => (
            <div key={k} className={row}>
              <dt className="text-neutral-400">{t(k)}</dt>
              <dd className="font-medium text-right break-all">{v}</dd>
            </div>
          ))}
          <div className={row}>
            <dt className="text-neutral-400">{t("wel.language")}</dt>
            <dd><LangSwitch /></dd>
          </div>
        </dl>
        <button onClick={close} className="w-full rounded-lg bg-amber-400 text-black font-semibold py-3 hover:bg-amber-300">{t(`wel.${role}.cta`)}</button>
      </div>
    </div>
  );
}
