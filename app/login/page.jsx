"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useT, useLocale, applyLocaleAfterLogin } from "@/lib/i18n/client";
import { saveChurchSettings } from "@/lib/churchSettings";
import LangSwitch from "../LangSwitch";

const input = "w-full rounded-lg bg-neutral-800 border border-neutral-700 px-3 py-2 outline-none focus:border-amber-400";
const EMPTY = { church: "", city: "", country: "", first: "", last: "", email: "", password: "", confirm: "" };

export default function Login() {
  const t = useT();
  const locale = useLocale();
  const [mode, setMode] = useState("in");          // "in" | "up" | "forgot"
  const [f, setF] = useState(EMPTY);
  const [msg, setMsg] = useState(null);
  const [info, setInfo] = useState(null);             // message de réussite (lien envoyé)
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);                // délai avant de pouvoir redemander un lien
  useEffect(() => { if (wait <= 0) return; const id = setTimeout(() => setWait((w) => w - 1), 1000); return () => clearTimeout(id); }, [wait]);
  useEffect(() => {                                   // lien de réinitialisation expiré / déjà utilisé : l'API de rappel nous renvoie ici
    if (new URLSearchParams(location.search).get("link") === "invalid") setMsg(t("login.linkInvalid"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const set = (k) => (e) => setF((cur) => ({ ...cur, [k]: e.target.value }));
  const up = mode === "up";
  const forgot = mode === "forgot";

  const submit = async (e) => {
    e.preventDefault();
    setMsg(null);
    setInfo(null);

    if (forgot) {                                     // mot de passe oublié : Supabase envoie un lien par email
      if (wait > 0) return;
      setBusy(true);
      const { error } = await createClient().auth.resetPasswordForEmail(f.email.trim(), { redirectTo: `${location.origin}/auth/callback?next=/reset-password` });
      setBusy(false);
      if (error && error.status === 429) return setMsg(t("login.resetWait"));
      if (error && error.status >= 500) return setMsg(t("login.resetFail"));    // l'email n'a pas pu partir (SMTP) : on ne fait pas croire que c'est envoyé
      setInfo(t("login.resetSent"));                  // même réponse que l'email existe ou non (on ne révèle pas qui a un compte)
      setWait(60);
      return;
    }

    if (up && f.password !== f.confirm) return setMsg(t("login.mismatch"));
    setBusy(true);
    const supabase = createClient();

    if (!up) {
      const { data, error } = await supabase.auth.signInWithPassword({ email: f.email, password: f.password });
      if (error) { setBusy(false); return setMsg(error.message); }
      await applyLocaleAfterLogin(supabase);          // langue choisie sur cette page, sinon celle du profil / de l'église
      location.assign(data?.user?.app_metadata?.must_change_password ? "/change-password" : "/");                 // page d'accueil : on reste en « connexion en cours » jusqu'à son chargement
      return;
    }

    const { data, error } = await supabase.auth.signUp({ email: f.email, password: f.password });
    if (error) { setBusy(false); return setMsg(error.message); }
    if (!data.session) {                           // la confirmation par email est encore activée dans Supabase
      setBusy(false);
      return setMsg(t("login.confirmEmail"));
    }
    const { error: e2 } = await supabase.rpc("create_church", {
      church_name: f.church.trim() || t("login.defaultChurch", { city: f.city.trim() }),
      church_city: f.city.trim(),
      church_country: f.country.trim(),
      first: f.first.trim(),
      last: f.last.trim(),
    });
    if (e2) { setBusy(false); return setMsg(e2.message); }
    // la langue choisie devient celle de l'église (proposée à ses futurs membres) et celle du profil
    try {
      const { data: m } = await supabase.from("memberships").select("church_id").eq("user_id", data.user.id).limit(1).maybeSingle();
      if (m?.church_id) await saveChurchSettings(m.church_id, { default_locale: locale });
    } catch {}
    await applyLocaleAfterLogin(supabase);
    location.assign("/");
  };

  return (
    <main className="min-h-screen bg-neutral-900 text-white flex flex-col items-center justify-center p-6">
      <LangSwitch className="absolute top-4 right-4" />
      <a href="/" className="flex items-center gap-3 mb-8">
        <img src="/logo-96.png" alt="" className="h-12 w-12" />
        <span className="text-3xl font-semibold">Hosanna <span className="text-amber-400">Cast</span></span>
      </a>
      <form onSubmit={submit} className="w-full max-w-sm space-y-3">
        <h1 className="text-lg font-medium">{forgot ? t("login.forgotTitle") : up ? t("login.signUpTitle") : t("login.signIn")}</h1>
        {forgot && <p className="text-sm text-neutral-400">{t("login.forgotDesc")}</p>}
        {up && (
          <>
            <input placeholder={t("login.church")} value={f.church} onChange={set("church")} className={input} />
            <div className="grid grid-cols-2 gap-3">
              <input required placeholder={t("login.city")} value={f.city} onChange={set("city")} className={input} />
              <input required placeholder={t("login.country")} value={f.country} onChange={set("country")} className={input} />
              <input required placeholder={t("login.first")} value={f.first} onChange={set("first")} className={input} />
              <input required placeholder={t("login.last")} value={f.last} onChange={set("last")} className={input} />
            </div>
          </>
        )}
        <input type="email" required autoComplete="email" placeholder={up ? t("login.emailReq") : t("login.email")} value={f.email} onChange={set("email")} className={input} />
        {!forgot && <input type="password" required minLength={8} maxLength={72} autoComplete={up ? "new-password" : "current-password"} placeholder={up ? t("login.passwordReq") : t("login.password")} value={f.password} onChange={set("password")} className={input} />}
        {up && <input type="password" required minLength={8} maxLength={72} autoComplete="new-password" placeholder={t("login.confirm")} value={f.confirm} onChange={set("confirm")} className={input} />}
        {mode === "in" && <button type="button" onClick={() => { setMode("forgot"); setMsg(null); setInfo(null); }} className="block text-sm text-neutral-400 hover:text-amber-300">{t("login.forgot")}</button>}
        {msg && <p className="text-sm text-amber-300">{msg}</p>}
        {info && <p className="text-sm text-green-400">{info}</p>}
        <button disabled={busy || (forgot && wait > 0)} className="w-full rounded-lg bg-amber-400 text-black font-medium py-2 hover:bg-amber-300 disabled:opacity-50 transition duration-100 active:scale-95">
          {busy ? (
            <span className="inline-flex items-center justify-center gap-2">
              <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity="0.25" /><path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>
              {forgot ? t("login.sending") : up ? t("login.busyUp") : t("login.busyIn")}
            </span>
          ) : forgot ? (wait > 0 ? t("login.resend", { s: wait }) : t("login.sendLink")) : up ? t("login.submitUp") : t("login.submitIn")}
        </button>
        <button type="button" onClick={() => { setMode(forgot || up ? "in" : "up"); setMsg(null); setInfo(null); }} className="w-full text-sm text-neutral-400 hover:text-white">
          {forgot ? t("login.backToLogin") : up ? t("login.haveAccount") : t("login.noAccount")}
        </button>
      </form>
    </main>
  );
}
