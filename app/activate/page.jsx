"use client";
import { Suspense, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useT } from "@/lib/i18n/client";
import LangSwitch from "../LangSwitch";

const input = "w-full rounded-lg bg-neutral-800 border border-neutral-600 px-3 py-2 outline-none focus:border-amber-400";

// Le lien n'est consommé qu'à l'enregistrement du mot de passe : on peut fermer la page et revenir.
function Activate() {
  const t = useT();
  const token = useSearchParams().get("k") || "";
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const email = useRef("");                       // rempli une fois le lien vérifié (permet de réessayer)
  const valid = !!token && pw.length >= 8 && pw === confirm;

  const submit = async (e) => {
    e.preventDefault();
    if (!valid) return;
    setBusy(true); setMsg(null);
    const db = createClient();
    try {
      if (!email.current) {
        const { data, error } = await db.auth.verifyOtp({ type: "recovery", token_hash: token });
        if (error) throw new Error(t("msg.invalid"));
        email.current = data.user.email;
      }
      const res = await fetch("/api/auth/change-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: pw }) });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || t("pwd.fail"));
      await db.auth.signOut({ scope: "global" });
      const { error } = await db.auth.signInWithPassword({ email: email.current, password: pw });
      location.assign(error ? "/login" : "/");
    } catch (err) { setMsg(err.message); setBusy(false); }
  };

  return (
    <main className="min-h-screen bg-neutral-900 text-white flex flex-col items-center justify-center p-6">
      <LangSwitch className="absolute top-4 right-4" />
      <img src="/logo-96.png" alt="" className="h-14 w-14 mb-4" />
      <form onSubmit={submit} className="w-full max-w-sm space-y-3">
        <h1 className="text-2xl font-semibold text-center">{t("msg.subject")}</h1>
        <p className="text-neutral-300 text-center">{t("msg.activate")}</p>
        <input type="password" required minLength={8} maxLength={72} autoComplete="new-password" placeholder={t("pwd.new")} value={pw} onChange={(e) => setPw(e.target.value)} className={input} />
        <input type="password" required minLength={8} maxLength={72} autoComplete="new-password" placeholder={t("pwd.confirm")} value={confirm} onChange={(e) => setConfirm(e.target.value)} className={input} />
        {msg && <p className="text-sm text-amber-300">{msg}</p>}
        <button disabled={busy || !valid} className="w-full rounded-lg bg-amber-400 text-black font-semibold py-3 hover:bg-amber-300 disabled:opacity-50">{busy ? t("common.saving") : t("msg.choose")}</button>
      </form>
    </main>
  );
}
export default function Page() { return <Suspense fallback={null}><Activate /></Suspense>; }
