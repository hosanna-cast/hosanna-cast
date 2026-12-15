"use client";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useT, useLocale, applyLocaleAfterLogin } from "@/lib/i18n/client";
import { saveChurchSettings } from "@/lib/churchSettings";
import LangSwitch from "../LangSwitch";
import CountrySelect from "./CountrySelect";

const input = "w-full rounded-lg bg-neutral-800 border border-neutral-600 px-3 py-2 outline-none placeholder:text-neutral-400 focus:border-amber-400";
const RESET_KEY = "hc.resetSent";
const MAX_SENDS = 3;                                   // 3 liens possibles…
const LOCK = 15 * 60 * 1000;                           // …puis 15 minutes d'attente (le lien lui-même reste valable 1 heure)
const EMPTY = { church: "", city: "", country: "", first: "", last: "", email: "", password: "", confirm: "" };

export default function Login() {
  const t = useT();
  const locale = useLocale();
  const [mode, setMode] = useState("in");          // "in" | "up" | "forgot"
  const [f, setF] = useState(EMPTY);
  const [msg, setMsg] = useState(null);
  const [sentTo, setSentTo] = useState(null);         // email auquel le lien vient d'être envoyé : affiche l'écran « lien envoyé » (jamais à l'ouverture)
  const [busy, setBusy] = useState(false);
  // 3 liens maximum, puis 15 minutes d'attente (mémorisé dans ce navigateur : un rafraîchissement ne remet rien à zéro)
  const [sent, setSent] = useState(null);             // { e: email, n: nombre d'envois, l: heure du dernier envoi (ms) }
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { try { const s = JSON.parse(localStorage.getItem(RESET_KEY) || "null"); if (s && s.l && Date.now() - s.l < LOCK) setSent(s); } catch {} }, []);
  useEffect(() => { if (!sent) return; const id = setInterval(() => setNow(Date.now()), 15000); return () => clearInterval(id); }, [sent]);
  useEffect(() => {                                   // lien de réinitialisation expiré / déjà utilisé : l'API de rappel nous renvoie ici
    if (new URLSearchParams(location.search).get("link") === "invalid") setMsg(t("login.linkInvalid"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [checking, setChecking] = useState(true);   // vérification de la session en cours : on affiche un écran de chargement, jamais le formulaire
  useEffect(() => {                                   // déjà connecté sur cet appareil : on entre directement, sans formulaire ni mot de passe
    let alive = true;
    (async () => {
      const supabase = createClient();
      // getSession lit la session mémorisée sur l'appareil (instantané, pas d'appel réseau) et la renouvelle si besoin
      const { data: { session } } = await supabase.auth.getSession();
      if (!alive) return;
      if (session?.user) {
        // anti-boucle : si on revient ici juste après une entrée automatique, la session est refusée par le serveur → on affiche le formulaire
        let recent = false;
        try { recent = Date.now() - Number(sessionStorage.getItem("hc.autoEnter") || 0) < 10000; } catch {}
        if (!recent) {
          try { sessionStorage.setItem("hc.autoEnter", String(Date.now())); } catch {}
          location.replace(session.user.app_metadata?.must_change_password ? "/change-password" : "/control");
          return;                                     // on reste sur l'écran de chargement pendant la redirection
        }
        await supabase.auth.signOut({ scope: "local" });
      }
      setChecking(false);
    })();
    return () => { alive = false; };
  }, []);
  const set = (k) => (e) => setF((cur) => ({ ...cur, [k]: e.target.value }));
  const up = mode === "up";
  const forgot = mode === "forgot";
  const mail = f.email.trim().toLowerCase();
  const st = sent && sent.e === mail && now - sent.l < LOCK ? sent : null;   // envois récents pour cet email (sinon on repart de zéro)
  const locked = !!st && st.n >= MAX_SENDS;                    // les 3 liens sont partis : on attend
  const left = locked ? st.l + LOCK - now : 0;                 // temps restant (ms)
  const minutes = Math.max(1, Math.ceil(left / 60000));
  const waitText = minutes + " min";

  // mot de passe oublié : Supabase envoie un lien par email. Appelé seulement par un clic (« Envoyer le lien » / « Renvoyer le lien »).
  const sendLink = async () => {
    setMsg(null);
    const to = f.email.trim();
    if (!to) return;
    const t0 = Date.now();
    const cur = sent && sent.e === mail && t0 - sent.l < LOCK ? sent.n : 0;
    if (cur >= MAX_SENDS) { setSentTo(to); return; }  // 3 liens déjà envoyés : on attend 15 minutes
    setBusy(true);
    const { error } = await createClient().auth.resetPasswordForEmail(to, { redirectTo: `${location.origin}/auth/callback?next=/reset-password` });
    setBusy(false);
    if (error && error.status === 429) return setMsg(t("login.resetWait"));
    if (error && error.status >= 500) return setMsg(t("login.resetFail"));    // l'email n'a pas pu partir (SMTP) : on ne fait pas croire que c'est envoyé
    const s = { e: mail, n: cur + 1, l: Date.now() };       // seuls les envois réussis comptent
    setSent(s); setNow(Date.now());
    try { localStorage.setItem(RESET_KEY, JSON.stringify(s)); } catch {}
    setSentTo(to);                                    // même écran que l'email existe ou non (on ne révèle pas qui a un compte)
  };

  const submit = async (e) => {
    e.preventDefault();
    setMsg(null);
    if (forgot) { await sendLink(); return; }

    if (up && !f.country) return setMsg(t("login.countryRequired"));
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
      church_name: f.church.trim() || t("login.defaultChurch", { city: f.city.trim() }).slice(0, 40),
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

  if (checking) {                                     // écran de chargement (logo + spinner) pendant qu'on vérifie la session
    return (
      <main className="min-h-screen text-white flex flex-col items-center justify-center p-6">
        <img src="/logo-96.png" alt="" className="h-14 w-14" />
        <span className="mt-3 text-3xl font-semibold">Hosanna <span className="text-amber-400">Cast</span></span>
        <svg className="mt-8 h-6 w-6 animate-spin text-amber-400" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity="0.25" /><path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>
      </main>
    );
  }

  return (
    <main className="min-h-screen text-white flex flex-col items-center justify-center p-6">
      <LangSwitch className="absolute top-4 right-4" />
      <a href="/" className="flex items-center gap-3">
        <img src="/logo-96.png" alt="" className="h-12 w-12" />
        <span className="text-3xl font-semibold">Hosanna <span className="text-amber-400">Cast</span></span>
      </a>
      <p className="mt-2 mb-8 text-base text-amber-400">Project the Word, simply.</p>
      <form onSubmit={submit} className="w-full max-w-sm space-y-3">
        {forgot && sentTo ? (
          <>
            <p className="text-lg font-medium">{t("login.sentTo", { email: sentTo })}</p>
            <p className="text-sm text-neutral-200">{t("login.sentIfExists")}</p>
            <p className="text-sm text-neutral-200">{t("login.linkValid")}</p>
            {msg && <p className="text-sm text-amber-300">{msg}</p>}
            <button type="button" onClick={sendLink} disabled={busy || locked} className="w-full rounded-lg bg-amber-400 text-black font-medium py-2 hover:bg-amber-300 disabled:opacity-50 transition duration-100 active:scale-95">
              {busy ? t("login.sending") : t("login.resendLink")}
            </button>
            {locked && <p className="text-sm text-amber-300">{t("login.resendLocked", { d: waitText })}</p>}
            <button type="button" onClick={() => { setSentTo(null); setF((c) => ({ ...c, email: "" })); setMsg(null); }} className="w-full rounded-lg border border-neutral-500 py-2 text-neutral-100 hover:bg-neutral-800 transition duration-100 active:scale-95">
              {t("login.otherEmail")}
            </button>
            <button type="button" onClick={() => { setMode("in"); setSentTo(null); setMsg(null); }} className="w-full rounded-lg border border-neutral-500 py-2 text-neutral-100 hover:bg-neutral-800 transition duration-100 active:scale-95">
              {t("login.backToLogin")}
            </button>
          </>
        ) : (
          <>
        <h1 className="text-lg font-medium">{forgot ? t("login.forgotTitle") : up ? t("login.signUpTitle") : t("login.signIn")}</h1>
        {forgot && <p className="text-sm text-neutral-200">{t("login.forgotDesc")}</p>}
        {up && (
          <>
            <input maxLength={40} placeholder={t("login.church")} value={f.church} onChange={set("church")} className={input} />
            <div className="grid grid-cols-2 gap-3">
              <input required placeholder={t("login.city")} value={f.city} onChange={set("city")} className={input} />
              <CountrySelect value={f.country} onChange={(country) => setF((cur) => ({ ...cur, country }))} className={input} />
              <input required placeholder={t("login.first")} value={f.first} onChange={set("first")} className={input} />
              <input required placeholder={t("login.last")} value={f.last} onChange={set("last")} className={input} />
            </div>
          </>
        )}
        <input type="email" required autoComplete="email" placeholder={up ? t("login.emailReq") : t("login.email")} value={f.email} onChange={set("email")} className={input} />
        {!forgot && <input type="password" required minLength={8} maxLength={72} autoComplete={up ? "new-password" : "current-password"} placeholder={up ? t("login.passwordReq") : t("login.password")} value={f.password} onChange={set("password")} className={input} />}
        {up && <input type="password" required minLength={8} maxLength={72} autoComplete="new-password" placeholder={t("login.confirm")} value={f.confirm} onChange={set("confirm")} className={input} />}
        {mode === "in" && <button type="button" onClick={() => { setMode("forgot"); setMsg(null); setSentTo(null); }} className="block text-sm text-neutral-200 hover:text-amber-300">{t("login.forgot")}</button>}
        {msg && <p className="text-sm text-amber-300">{msg}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-amber-400 text-black font-medium py-2 hover:bg-amber-300 disabled:opacity-50 transition duration-100 active:scale-95">
          {busy ? (
            <span className="inline-flex items-center justify-center gap-2">
              <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity="0.25" /><path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></svg>
              {forgot ? t("login.sending") : up ? t("login.busyUp") : t("login.busyIn")}
            </span>
          ) : forgot ? t("login.sendLink") : up ? t("login.submitUp") : t("login.submitIn")}
        </button>
        <button type="button" onClick={() => { setMode(forgot || up ? "in" : "up"); setMsg(null); setSentTo(null); }} className={forgot ? "w-full rounded-lg border border-neutral-500 py-2 text-neutral-100 hover:bg-neutral-800 transition duration-100 active:scale-95" : "w-full text-sm text-neutral-200 hover:text-white"}>
          {forgot ? t("login.backToLogin") : up ? t("login.haveAccount") : t("login.noAccount")}
        </button>
          </>
        )}
      </form>
    </main>
  );
}
