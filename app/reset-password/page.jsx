"use client";
// Page ouverte depuis le lien « mot de passe oublié » reçu par email (voir /auth/callback) :
// la personne choisit son nouveau mot de passe et le confirme.
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useT } from "@/lib/i18n/client";
import LangSwitch from "../LangSwitch";

const input = "w-full rounded-lg bg-neutral-800 border border-neutral-600 px-3 py-2 outline-none placeholder:text-neutral-400 focus:border-amber-400";

export default function ResetPassword() {
  const t = useT();
  const [email, setEmail] = useState("");
  const [ready, setReady] = useState(false);
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {                                   // sans session de récupération valide : retour à la connexion avec un message
    createClient().auth.getUser().then(({ data }) => {
      if (!data?.user) { location.assign("/login?link=invalid"); return; }
      setEmail(data.user.email || "");
      setReady(true);
    });
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setMsg(null);
    if (pw.length < 8) return setMsg(t("api.passwordShort"));
    if (pw !== confirm) return setMsg(t("pwd.mismatch"));
    setBusy(true);
    try {
      const res = await fetch("/api/auth/change-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: pw }) });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || t("pwd.fail"));
      // sécurité : toutes les anciennes sessions sont fermées (autres appareils), puis nouvelle connexion avec le nouveau mot de passe
      const supabase = createClient();
      await supabase.auth.signOut({ scope: "global" });
      const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
      location.assign(error ? "/login" : "/");
    } catch (err) {
      setMsg(err.message);
      setBusy(false);
    }
  };

  const type = show ? "text" : "password";
  return (
    <main className="min-h-screen bg-neutral-900 text-white flex flex-col items-center justify-center p-6">
      <LangSwitch className="absolute top-4 right-4" />
      <div className="flex items-center gap-3 mb-8">
        <img src="/logo-96.png" alt="" className="h-12 w-12" />
        <span className="text-3xl font-semibold">Hosanna <span className="text-amber-400">Cast</span></span>
      </div>
      <form onSubmit={submit} className="w-full max-w-sm space-y-3">
        <h1 className="text-lg font-medium">{t("rst.title")}</h1>
        <p className="text-sm text-neutral-200">{t("rst.desc")}</p>
        <input type={type} required minLength={8} maxLength={72} autoFocus autoComplete="new-password" disabled={!ready} placeholder={t("pwd.new")} value={pw} onChange={(e) => setPw(e.target.value)} className={input} />
        <input type={type} required minLength={8} maxLength={72} autoComplete="new-password" disabled={!ready} placeholder={t("pwd.confirm")} value={confirm} onChange={(e) => setConfirm(e.target.value)} className={input} />
        <button type="button" onClick={() => setShow((x) => !x)} className="text-sm text-neutral-200 hover:text-white">{show ? t("rst.hide") : t("rst.show")}</button>
        {confirm && pw === confirm && pw.length >= 8 && <p className="text-sm text-green-400">{t("rst.match")}</p>}
        {msg && <p className="text-sm text-amber-300">{msg}</p>}
        <button disabled={busy || !ready || pw.length < 8 || pw !== confirm} className="w-full rounded-lg bg-amber-400 text-black font-medium py-2 hover:bg-amber-300 disabled:opacity-50 transition duration-100 active:scale-95">
          {busy ? t("common.saving") : t("rst.submit")}
        </button>
        <p className="text-xs text-neutral-300">{t("rst.hint")}</p>
      </form>
    </main>
  );
}
