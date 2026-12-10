"use client";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { ROLE_IDS, roleLabel, roleDesc } from "@/lib/roles";
import { useT, useLocale, useSetLocale } from "@/lib/i18n/client";
import { LOCALES, LOCALE_IDS, makeT } from "@/lib/i18n";
import { fetchChurchSettings, saveChurchSettings, saveChurchSettingsSoon, migrateLegacy, appliedOf, watchChurchSettings, cacheLocally } from "@/lib/churchSettings";
import { openScreen } from "@/lib/screen";
import { ScreenPreview } from "../display/Screen";
import Backgrounds, { MAX_BG, DEFAULT_TEXT, bgStyle } from "../control/Backgrounds";
import { THEME_BG, THEMES, DEFAULT_THEME, sameBg } from "@/lib/verseThemes";
import DisplaySettings from "../control/DisplaySettings";
import Tuto from "./Tuto";
import CountrySelect from "../login/CountrySelect";
import PhoneInput from "./PhoneInput";
import { findCountry, dialOf, cleanPhone, waDigits } from "@/lib/countries";
import { DEFAULT_SETTINGS, mergeSettings, resizeLogo, LOGO_MAX, LIMITS } from "@/lib/displaySettings";

const card = "rounded-xl bg-neutral-800/60 border border-neutral-700 p-4";
const field = "rounded-lg bg-neutral-900 border border-neutral-600 px-3 py-2 text-sm outline-none focus:border-amber-400 w-full";
const select = "rounded-lg bg-neutral-800 border border-neutral-600 px-2 py-1.5 text-sm outline-none focus:border-amber-400";

const SAMPLE_VERSE = { ref: "Jean 3:16", version: "LSG", text: "Car Dieu a tant aimé le monde qu'il a donné son Fils unique, afin que quiconque croit en lui ne périsse point, mais qu'il ait la vie éternelle." };

export default function AdminPanel({ churchName, churchId, token, defaultLocale = "fr", defaultCountry = "", defaultCity = "" }) {
  const t = useT();
  const locale = useLocale();
  const setLocale = useSetLocale();
  const [churchLocale, setChurchLocale] = useState(defaultLocale);
  const [langSaved, setLangSaved] = useState(false);
  const [country, setCountry] = useState(defaultCountry);
  const [countrySaved, setCountrySaved] = useState(false);
  const churchDial = dialOf(findCountry(country)?.code);              // indicatif du pays de l'église
  const phonePrefix = churchDial ? `+${churchDial} ` : "+";           // valeur de départ des champs téléphone
  const [members, setMembers] = useState(null);
  const [msg, setMsg] = useState(null);
  const [section, setSection] = useState("profils");     // section affichée à droite : "profils" | "fond" | "affichage" | "langue"
  const db = () => createClient();
  const [info, setInfo] = useState({ name: churchName, city: defaultCity });
  const [savedName, setSavedName] = useState(churchName);
  const [infoSaved, setInfoSaved] = useState(false);
  const saveInfo = async (e) => {
    e.preventDefault(); setMsg(null); setInfoSaved(false);
    const { error } = await db().rpc("set_church_info", { new_name: info.name, new_city: info.city });
    if (error) return setMsg(t("admin.saveFail", { msg: error.message }));
    setSavedName(info.name.trim()); setInfoSaved(true); setTimeout(() => setInfoSaved(false), 2000);
  };
  const changeCountry = async (v) => {
    const before = country;
    setMsg(null); setCountry(v); setCountrySaved(false);
    const { error } = await db().rpc("set_church_country", { new_country: v });
    if (error) { setCountry(before); setMsg(t("admin.saveFail", { msg: error.message })); }
    else { setCountrySaved(true); setTimeout(() => setCountrySaved(false), 2000); }
  };

  // fond / texte / logo : on prépare d'abord (brouillon + aperçu), puis « Appliquer » les envoie à l'écran
  const [bgs, setBgs] = useState(() => Array(MAX_BG).fill(null));
  const [bgActive, setBgActive] = useState(-1);                       // fond choisi (brouillon)
  const [bgTheme, setBgTheme] = useState(null);                       // ambiance des versets choisie (brouillon) : « ocean » par défaut
  const themeRef = useRef(null);                                      // même valeur, lue à l'enregistrement
  const [textColor, setTextColor] = useState(DEFAULT_TEXT);           // couleur du texte choisie (brouillon)
  const [logo, setLogo] = useState(null);                             // logo choisi (brouillon)
  const [topLogo, setTopLogo] = useState(DEFAULT_SETTINGS.top);       // position / taille du logo (brouillon)
  const [applied, setApplied] = useState({ bg: null, theme: null, text: DEFAULT_TEXT, logo: null });   // ce qui est vraiment sur l'écran
  const [dset, setDset] = useState(DEFAULT_SETTINGS);
  const dsetRef = useRef(DEFAULT_SETTINGS);
  const appliedRef = useRef({ bg: null, theme: null, text: DEFAULT_TEXT, logo: null });
  const scr = useRef(null);
  const bgsRef = useRef({});                                     // dernier état enregistré { slots, active, textColor, applied }
  const logoRef = useRef(null);
  // lit les réglages de l'église (table church_settings) et les met dans le formulaire ; reprend l'ancien stockage du navigateur si l'église n'a encore rien
  const loadShared = useCallback(async () => {
    let { data } = await fetchChurchSettings(churchId);
    if (!data) { const legacy = await migrateLegacy(churchId); if (legacy) data = legacy; }
    const saved = data?.bgs || {};
    const slots = Array.from({ length: MAX_BG }, (_, i) => saved?.slots?.[i] || null);
    const ap = { ...appliedOf(saved), logo: data?.logo || null };
    const th = THEMES[saved?.theme] ? saved.theme : (THEMES[ap.theme] ? ap.theme : null);
    themeRef.current = th; setBgTheme(th);
    bgsRef.current = { slots, active: slots[saved?.active] ? saved.active : -1, theme: th, textColor: saved?.textColor || DEFAULT_TEXT, applied: { bg: ap.bg, theme: ap.theme, text: ap.text } };
    logoRef.current = ap.logo;
    setBgs(slots); setBgActive(bgsRef.current.active); setTextColor(bgsRef.current.textColor);
    appliedRef.current = ap; setApplied(ap); setLogo(ap.logo);
    dsetRef.current = mergeSettings(data?.display); setDset(dsetRef.current); setTopLogo(dsetRef.current.top);
    if (data?.default_locale) setChurchLocale(data.default_locale);
    cacheLocally({ display: dsetRef.current, logo: ap.logo });
  }, [churchId]);
  useEffect(() => {
    loadShared();
    scr.current = openScreen(token, (m) => {
      // l'écran vient de s'ouvrir et demande son fond, la couleur du texte et ses réglages (ce qui est appliqué, pas le brouillon)
      if (m.type === "bg?" || m.type === "display?") {
        const a = appliedRef.current;
        scr.current?.postMessage({ type: "bg", bg: a.bg, theme: a.theme, textColor: a.text });
        scr.current?.postMessage({ type: "settings", settings: dsetRef.current });
        if (a.logo) scr.current?.postMessage({ type: "logo", logo: a.logo });
      }
    });
    return () => scr.current?.close();
  }, [churchId, token, loadShared]);

  // un autre administrateur modifie les réglages : on recharge (sans écraser un brouillon en cours de saisie)
  useEffect(() => watchChurchSettings(churchId, () => { if (!dirtyRef.current) loadShared(); }), [churchId, loadShared]);

  // fonds préparés : enregistrés pour toute l'église (un seul envoi, les images sont déjà réduites)
  const persist = (slots, active, tc, ap) => {
    const next = { slots, active, theme: themeRef.current, textColor: tc, applied: { bg: ap.bg && ap.bg === slots[active] ? null : ap.bg, theme: ap.theme, text: ap.text } };   // l'image n'est enregistrée qu'une fois (envoi 2× plus léger) : « appliqué » = fond actif
    bgsRef.current = next;
    saveChurchSettings(churchId, { bgs: next }).then((err) => { if (err) setMsg(t("admin.saveFail", { msg: err.message })); });
    return true;
  };
  const draftBg = bgs[bgActive] || null;                       // fond d'écran (image / couleur)
  const draftTheme = bgTheme || null;                           // thème
  const dirtyRef = useRef(false);
  const dirty = !sameBg(draftBg, applied.bg) || draftTheme !== (applied.theme || null) || textColor !== applied.text || logo !== applied.logo || topLogo.side !== dset.top.side || topLogo.size !== dset.top.size;
  dirtyRef.current = dirty;
  // Fond d'écran, thème et couleur du texte : appliqués TOUT DE SUITE (enregistrés pour l'église + envoyés à l'écran).
  // Seuls le logo et sa position passent encore par « Appliquer ».
  const commit = (slots, active, th, tc) => {
    const prev = appliedRef.current;
    const next = { bg: slots[active] || null, theme: th || null, text: tc, logo: prev.logo };
    themeRef.current = th || null;
    persist(slots, active, tc, next);
    scr.current?.postMessage({ type: "bg", bg: next.bg, theme: next.theme, textColor: next.text });
    appliedRef.current = next; setApplied(next);
  };
  const pickBg = (i) => { if (i < 0) return; setBgActive(i); commit(bgs, i, bgTheme, textColor); };   // un 2e clic sur l'image choisie ne la retire plus (✕ pour la supprimer)
  const pickTheme = (id) => { setBgTheme(id); commit(bgs, bgActive, id, textColor); };
  const setBgSlot = (i, bg) => {
    const slots = bgs.map((x, k) => (k === i ? bg : x));
    const act = bgs[i] && bgActive !== i ? bgActive : i;      // une nouvelle image devient le fond d'écran tout de suite
    setBgs(slots); setBgActive(act); commit(slots, act, bgTheme, textColor);
  };
  const removeBg = (i) => {
    const slots = bgs.map((x, k) => (k === i ? null : x)); const act = bgActive === i ? -1 : bgActive;
    setBgs(slots); setBgActive(act); commit(slots, act, bgTheme, textColor);
  };
  const pickText = (c) => { setTextColor(c); commit(bgs, bgActive, bgTheme, c); };

  // « Appliquer » : n'envoie à l'écran que ce qui a changé (fond, texte, logo)
  const applyAll = () => {
    const prev = appliedRef.current;
    const next = { bg: draftBg, theme: draftTheme, text: textColor, logo };
    if (!persist(bgs, bgActive, textColor, next)) return;
    if (!sameBg(next.bg, prev.bg) || next.theme !== (prev.theme || null) || next.text !== prev.text) scr.current?.postMessage({ type: "bg", bg: next.bg, theme: next.theme, textColor: next.text });
    if (next.logo !== prev.logo) { logoRef.current = next.logo; cacheLocally({ logo: next.logo }); saveChurchSettings(churchId, { logo: next.logo }).then((err) => err && setMsg(t("admin.saveFail", { msg: err.message }))); scr.current?.postMessage({ type: "logo", logo: next.logo }); }
    if (topLogo.side !== dsetRef.current.top.side || topLogo.size !== dsetRef.current.top.size) changeSettings(mergeSettings({ ...dsetRef.current, top: topLogo }));
    appliedRef.current = next; setApplied(next);
  };
  // « Annuler » : revient à ce qui est affiché sur l'écran
  const resetDraft = () => {
    const a = appliedRef.current;
    const th = THEMES[a.theme] ? a.theme : null;
    themeRef.current = th; setBgTheme(th);
    setBgActive(bgs.findIndex((x) => x && x === a.bg)); setTextColor(a.text); setLogo(a.logo); setTopLogo(dsetRef.current.top);
  };

  // réglages d'affichage : enregistrés tout de suite, envoyés à l'écran et aux consoles
  const changeSettings = (c) => {
    dsetRef.current = c; setDset(c); cacheLocally({ display: c, logo: logoRef.current });
    saveChurchSettingsSoon(churchId, { display: c });
    scr.current?.postMessage({ type: "settings", settings: c });
  };
  const [logoErr, setLogoErr] = useState("");
  const pickLogo = async (e) => {
    const f = e.target.files?.[0]; e.target.value = "";
    if (!f) return;
    try { setLogoErr(""); setLogo(await resizeLogo(f)); }
    catch (err) { setLogoErr(err.message === "png" ? t("admin.logo.notPng") : t("admin.logo.unreadable")); }
  };

  // création directe d'un profil (email + mot de passe provisoire)
  const EMPTY = { first: "", last: "", email: "", phone: "", role: "standard", channel: "" };
  const [form, setForm] = useState(null);             // null = formulaire fermé
  const [creating, setCreating] = useState(false);
  const [made, setMade] = useState(null);             // résultat de l’invitation { email, channel, text, error }
  const madeBox = useRef(null);
  useEffect(() => { if (made) madeBox.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [made]);   // le résultat reste visible
  const setF = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const createMember = async (e) => {
    e.preventDefault(); setMsg(null); setCreating(true);
    try {
      const res = await fetch("/api/admin/create-member", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, phone: cleanPhone(form.phone, churchDial), locale: churchLocale }) });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) { setMsg(out.error || t("admin.createFail")); return; }
      resetWa(cleanPhone(form.phone, churchDial));   // WhatsApp : on reprend le numéro saisi
      setMade({ email: form.email, ...out.sent });
      setForm(null);
      await load();
    } catch { setMsg(t("admin.connFail")); }
    finally { setCreating(false); }
  };

  const load = useCallback(async () => {
    const m = await db().rpc("list_members");
    if (m.error) setMsg(m.error.message); else setMembers(m.data);
  }, []);
  useEffect(() => { load(); }, [load]);

  const [waNum, setWaNum] = useState("");
  // numéro WhatsApp : celui enregistré dans le profil, sinon l'indicatif du pays de l'église (modifiable dans le champ)
  const resetWa = (phone) => setWaNum(phone || phonePrefix);
  const waUrl = (text) => `https://wa.me/${waDigits(waNum, churchDial)}?text=${encodeURIComponent(text)}`;   // sans numéro : choix du contact dans WhatsApp

  // modifier / supprimer un profil (API serveur : le compte lui-même est modifié ou supprimé)
  const [editId, setEditId] = useState(null);
  const [edit, setEdit] = useState(null);
  const [saving, setSaving] = useState(false);
  const setE = (k) => (e) => setEdit((x) => ({ ...x, [k]: e.target.value }));
  const api = async (method, body) => {
    const res = await fetch("/api/admin/member", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(out.error || t("admin.actionFail"));
    return out;
  };
  const startEdit = (u) => { setMsg(null); setMade(null); setEditId(u.user_id); setEdit({ first: u.first_name || "", last: u.last_name || "", email: u.email || "", phone: u.phone || phonePrefix, role: u.role }); };
  const [viewId, setViewId] = useState(null);         // 🔍 fiche ouverte
  const [resetId, setResetId] = useState(null);       // 🔑 choix e-mail / WhatsApp
  const fullName = (u) => [u.first_name, u.last_name].filter(Boolean).join(" ") || "—";
  const sendReset = async (u, channel) => {
    setMsg(null); setMade(null); resetWa(u.phone); setSaving(true);
    try {
      const out = await api("POST", { userId: u.user_id, channel, locale: churchLocale, reset: true });
      setMade({ email: u.email, reset: true, ...out.sent });
      setResetId(null);
    } catch (err) { setMsg(err.message); }
    finally { setSaving(false); }
  };
  const resend = async (channel) => {
    setMsg(null); resetWa(cleanPhone(edit.phone, churchDial)); setSaving(true);
    try {
      const out = await api("POST", { userId: editId, channel, locale: churchLocale });
      setMade({ email: edit.email, ...out.sent });
      setEditId(null); setEdit(null);
    } catch (err) { setMsg(err.message); }
    finally { setSaving(false); }
  };
  const saveEdit = async (e) => {
    e.preventDefault(); setMsg(null); setSaving(true);
    try {
      await api("PATCH", { userId: editId, ...edit, phone: cleanPhone(edit.phone, churchDial) });
      setEditId(null); setEdit(null);
      await load();
    } catch (err) { setMsg(err.message); }
    finally { setSaving(false); }
  };
  const remove = async (u) => {
    if (!confirm(t("admin.confirmDelete", { name: u.first_name || u.email }))) return;
    setMsg(null);
    try { await api("DELETE", { userId: u.user_id }); if (editId === u.user_id) { setEditId(null); setEdit(null); } }
    catch (err) { setMsg(err.message); }
    await load();
  };

  return (
    <main className="min-h-screen bg-neutral-900 text-white p-4 sm:p-8">
      <div className="max-w-5xl mx-auto space-y-5">
        <header className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold">{t("admin.title")}</h1>
            <p className="text-sm text-neutral-400">{savedName}</p>
          </div>
          <a href="/control" className="rounded-lg bg-amber-400 hover:bg-amber-300 text-black font-medium text-sm px-3.5 py-1.5">{t("admin.back")}</a>
        </header>

        {msg && !form && !editId && <p className="text-sm text-amber-300 bg-amber-400/10 rounded-lg px-3 py-2">{msg}</p>}

        <div className="grid gap-4 md:grid-cols-[200px_minmax(0,1fr)] items-start">
          {/* menu : titres à gauche (onglets en haut sur téléphone) */}
          <nav className="flex flex-wrap md:flex-col gap-1 rounded-xl bg-neutral-800/60 border border-neutral-700 p-2">
            {[["profils", t("admin.nav.profils")], ["fond", t("admin.nav.fond")], ["affichage", t("admin.nav.affichage")], ["eglise", t("admin.nav.eglise")], ["tuto", t("admin.nav.tuto")]].map(([k, l]) => (
              <button key={k} onClick={() => setSection(k)}
                className={`flex-1 md:flex-none text-left px-3 py-2 rounded-lg text-sm transition duration-100 active:scale-95 ${section === k ? "bg-amber-400 text-white font-medium" : "text-neutral-300 hover:bg-neutral-700"}`}>{l}</button>
            ))}
          </nav>

          {/* détails de la section choisie */}
          <div className="min-w-0">
          {section === "profils" && (
        <section className={card}>
          <h2 className="font-medium mb-1">{t("admin.profiles")}</h2>
          <p className="text-sm text-neutral-400 mb-3">{t("admin.profilesDesc")}</p>
          <ul className="text-sm text-neutral-400 space-y-1">
            {ROLE_IDS.map((r) => <li key={r}><b className="text-neutral-200 font-medium">{roleLabel(t, r)}</b> : {roleDesc(t, r)}</li>)}
          </ul>
        <div className="mt-5 pt-4 border-t border-neutral-700">
          <div className="flex items-center justify-between gap-3 mb-3">
            <h3 className="font-medium">{t("admin.team")}</h3>
            {!form && <button onClick={() => { setMade(null); resetWa(); setForm({ ...EMPTY, phone: phonePrefix }); }} className="rounded-lg bg-amber-400 hover:bg-amber-300 text-black font-medium text-sm px-3.5 py-1.5 active:scale-95 transition duration-100">{t("admin.addMember")}</button>}
          </div>

          {made && (
            <div ref={madeBox} className="mb-4 rounded-lg bg-green-500/10 border border-green-500/40 p-3 text-sm">
              <p className={`font-medium mb-1 ${made.error ? "text-amber-300" : "text-green-300"}`}>
                {made.error ? t("msg.failed", { msg: made.error }) : t(made.channel === "email" ? (made.reset ? "msg.resetSent" : "msg.sent") : "msg.waReady")}
              </p>
              <p className="text-neutral-300">{made.email}</p>
              {made.text && (
                <div className="mt-3 space-y-2">
                  <PhoneInput value={waNum} onChange={setWaNum} placeholder={t("admin.waPlaceholder")} />
                  <a href={waUrl(made.text)} target="_blank" rel="noopener noreferrer" className="inline-block rounded-lg bg-green-600 hover:bg-green-500 text-white font-medium px-3.5 py-2">{t("admin.waSend")}</a>
                  <p className="text-xs text-neutral-500">{t("admin.waHint")}</p>
                </div>
              )}
              <button onClick={() => setMade(null)} className="mt-2 ml-4 text-neutral-400 hover:text-white">{t("common.close")}</button>
            </div>
          )}

          {form && (
            <form onSubmit={createMember} className="mb-4 rounded-lg bg-neutral-800 p-3 space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <input required placeholder={t("admin.first")} value={form.first} onChange={setF("first")} className={field} />
                <input placeholder={t("admin.last")} value={form.last} onChange={setF("last")} className={field} />
              </div>
              <input required type="email" placeholder={t("admin.email")} value={form.email} onChange={setF("email")} className={field} />
              <PhoneInput value={form.phone} onChange={(v) => setForm((f) => ({ ...f, phone: v }))} placeholder={t("admin.phone")} />
              <select value={form.role} onChange={setF("role")} className={select + " w-full"}>
                {ROLE_IDS.map((r) => <option key={r} value={r}>{roleLabel(t, r)} : {roleDesc(t, r)}</option>)}
              </select>
              <fieldset className="flex flex-wrap items-center gap-4 text-sm">
                <legend className="text-neutral-400 mb-1">{t("msg.channel")}</legend>
                {[["email", t("wel.email")], ["whatsapp", "WhatsApp"]].map(([v, l]) => (
                  <label key={v} className="flex items-center gap-2"><input type="radio" name="channel" required value={v} checked={form.channel === v} onChange={setF("channel")} />{l}</label>
                ))}
              </fieldset>
              {msg && <p role="alert" className="text-sm text-amber-300 bg-amber-400/10 rounded-lg px-3 py-2">{msg}</p>}
              <div className="flex gap-2 pt-1">
                <button disabled={creating} className="flex-1 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-black font-medium text-sm py-2">{creating ? t("admin.creating") : t("admin.create")}</button>
                <button type="button" onClick={() => setForm(null)} className="rounded-lg bg-neutral-700 hover:bg-neutral-600 text-sm px-4">{t("common.cancel")}</button>
              </div>
            </form>
          )}
          {!members ? <p className="text-sm text-neutral-500">{t("common.loading")}</p> : (
            <div className="overflow-x-auto rounded-lg border border-neutral-700">
            <table className="w-full min-w-[34rem] text-sm text-left">
              <thead className="bg-neutral-900 text-xs uppercase text-neutral-400">
                <tr>{["admin.fullName", "admin.email", "admin.role", "admin.actions"].map((k) => <th key={k} className="px-3 py-2 font-medium">{t(k)}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-neutral-700">
              {members.map((u) => editId === u.user_id && edit ? (
                <tr key={u.user_id}><td colSpan={4} className="py-3">
                  <form onSubmit={saveEdit} className="rounded-lg bg-neutral-800 p-3 space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <input required placeholder={t("admin.first")} value={edit.first} onChange={setE("first")} className={field} />
                      <input placeholder={t("admin.last")} value={edit.last} onChange={setE("last")} className={field} />
                    </div>
                    <input required type="email" placeholder={t("admin.email")} value={edit.email} onChange={setE("email")} className={field} />
                    <PhoneInput value={edit.phone} onChange={(v) => setEdit((x) => ({ ...x, phone: v }))} placeholder={t("admin.phone")} />
                    <select value={edit.role} onChange={setE("role")} className={select + " w-full"}>
                      {ROLE_IDS.map((r) => <option key={r} value={r}>{roleLabel(t, r)} : {roleDesc(t, r)}</option>)}
                    </select>
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="text-neutral-400">{t("msg.resend")}</span>
                      {[["email", t("wel.email")], ["whatsapp", "WhatsApp"]].map(([v, l]) => (
                        <button key={v} type="button" disabled={saving} onClick={() => resend(v)} className="rounded-lg bg-neutral-700 hover:bg-neutral-600 px-3 py-1.5">{l}</button>
                      ))}
                    </div>
                    {msg && <p role="alert" className="text-sm text-amber-300 bg-amber-400/10 rounded-lg px-3 py-2">{msg}</p>}
                    <div className="flex gap-2 pt-1">
                      <button disabled={saving} className="flex-1 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-black font-medium text-sm py-2">{saving ? t("common.saving") : t("common.save")}</button>
                      <button type="button" onClick={() => { setEditId(null); setEdit(null); }} className="rounded-lg bg-neutral-700 hover:bg-neutral-600 text-sm px-4">{t("common.cancel")}</button>
                    </div>
                  </form>
                </td></tr>
              ) : (
                <Fragment key={u.user_id}>
                <tr className="hover:bg-neutral-800">
                  <td className="px-3 py-2">{fullName(u)} {u.is_me && <span className="text-xs text-amber-300">{t("admin.you")}</span>}</td>
                  <td className="px-3 py-2 text-neutral-400 break-all">{u.email}</td>
                  <td className="px-3 py-2"><span className="whitespace-nowrap rounded-full bg-neutral-700 px-2.5 py-0.5 text-xs text-amber-300">{ROLE_IDS.includes(u.role) ? roleLabel(t, u.role) : u.role}</span></td>
                  <td className="px-3 py-2 whitespace-nowrap">
                      <button type="button" onClick={() => { setResetId(null); setViewId(viewId === u.user_id ? null : u.user_id); }} title={t("admin.view")} aria-label={t("admin.view")} className="rounded-md px-2 py-1 text-base hover:bg-neutral-700 disabled:opacity-30 disabled:pointer-events-none active:scale-95 transition">🔍</button>
                      <button type="button" onClick={() => { setViewId(null); setResetId(null); startEdit(u); }} title={t("common.edit")} aria-label={t("common.edit")} className="rounded-md px-2 py-1 text-base hover:bg-neutral-700 disabled:opacity-30 disabled:pointer-events-none active:scale-95 transition">✏️</button>
                      <button type="button" onClick={() => { setViewId(null); setResetId(resetId === u.user_id ? null : u.user_id); }} disabled={u.is_me} title={t("admin.reset")} aria-label={t("admin.reset")} className="rounded-md px-2 py-1 text-base hover:bg-neutral-700 disabled:opacity-30 disabled:pointer-events-none active:scale-95 transition">🔑</button>
                      <button type="button" onClick={() => remove(u)} disabled={u.is_me} title={t("common.delete")} aria-label={t("common.delete")} className="rounded-md px-2 py-1 text-base hover:bg-neutral-700 disabled:opacity-30 disabled:pointer-events-none active:scale-95 transition">🗑️</button>
                  </td>
                </tr>
                {viewId === u.user_id && (
                  <tr><td colSpan={4} className="px-3 py-3 bg-neutral-800 space-y-1">
                    <p className="font-medium">{fullName(u)}</p>
                    <p className="text-neutral-300">{u.email}</p>
                    <p className="text-neutral-300">{u.phone ? <a href={`tel:${u.phone.replace(/[^\d+]/g, "")}`} className="hover:text-white">📞 {u.phone}</a> : <span className="text-neutral-500">📞 {t("admin.noPhone")}</span>}</p>
                    {ROLE_IDS.includes(u.role) && <p className="text-neutral-400"><b className="text-amber-300">{roleLabel(t, u.role)}</b> : {roleDesc(t, u.role)}</p>}
                  </td></tr>
                )}
                {resetId === u.user_id && (
                  <tr><td colSpan={4} className="px-3 py-3 bg-neutral-800">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-neutral-300">{t("msg.resend")}</span>
                      <button type="button" disabled={saving} onClick={() => sendReset(u, "email")} className="rounded-lg bg-amber-400 text-black font-medium px-3 py-1.5 disabled:opacity-60">✉️ {t("wel.email")}</button>
                      <button type="button" disabled={saving} onClick={() => sendReset(u, "whatsapp")} className="rounded-lg bg-green-600 text-white font-medium px-3 py-1.5 disabled:opacity-60">💬 WhatsApp</button>
                      <button type="button" onClick={() => setResetId(null)} className="text-neutral-400 hover:text-white px-2">{t("common.cancel")}</button>
                    </div>
                  </td></tr>
                )}
                </Fragment>
              ))}
              </tbody>
            </table>
            </div>
          )}
        </div>
        </section>
          )}

          {section === "fond" && (
        <section className={card}>
          <div className="flex items-center justify-between gap-3 mb-1">
            <h2 className="font-medium">{t("admin.bg.title")}</h2>
            <span className="text-xs text-neutral-500">{t("admin.bg.max")}</span>
          </div>
          <p className="text-sm text-neutral-400 mb-3">{t("admin.bg.desc")}</p>
          <Backgrounds slots={bgs} active={bgActive} onPick={pickBg} onSet={setBgSlot} onRemove={removeBg} textColor={textColor} onText={pickText} theme={bgTheme} onTheme={pickTheme} />
          <div className="mt-4 pt-3 border-t border-neutral-700">
            <div className="text-sm font-medium mb-1">{t("admin.logo.title")}</div>
            <p className="text-xs text-neutral-400 mb-2">{t("admin.logo.desc", { max: LOGO_MAX })}</p>
            <div className="flex items-center gap-3">
              <div className="h-16 w-16 rounded-lg bg-neutral-900 border border-neutral-700 flex items-center justify-center overflow-hidden">
                {logo ? <img src={logo} alt="Logo" className="max-h-full max-w-full object-contain" /> : <span className="text-xs text-neutral-600">{t("admin.logo.none")}</span>}
              </div>
              <label className="rounded-md bg-neutral-700 hover:bg-neutral-600 px-3 py-1.5 text-sm cursor-pointer active:scale-95 transition duration-100">
                {logo ? t("admin.logo.change") : t("admin.logo.add")}
                <input type="file" accept="image/png" className="hidden" onChange={pickLogo} />
              </label>
              {logo && <button type="button" onClick={() => setLogo(null)} className="text-sm text-neutral-400 hover:text-red-400">{t("admin.logo.remove")}</button>}
            </div>
            {logoErr && <p className="text-xs text-amber-300 mt-2">{logoErr}</p>}
            {logo && (
              <div className="mt-3 max-w-md space-y-3">
                <div>
                  <span className="block text-xs text-neutral-300 mb-1">{t("admin.logo.position")}</span>
                  <div className="grid grid-cols-2 gap-1 rounded-md bg-neutral-900 p-0.5" role="group" aria-label={t("admin.logo.position")}>
                    {[["left", t("admin.logo.topLeft")], ["right", t("admin.logo.topRight")]].map(([k, l]) => (
                      <button key={k} type="button" aria-pressed={topLogo.side === k} onClick={() => setTopLogo((t) => ({ ...t, side: k }))}
                        className={`rounded py-1.5 text-xs transition active:scale-95 ${topLogo.side === k ? "bg-amber-400 text-black font-medium" : "text-neutral-300 hover:bg-neutral-700"}`}>{l}</button>
                    ))}
                  </div>
                </div>
                <label className="block">
                  <span className="flex justify-between text-xs text-neutral-300 mb-0.5"><span>{t("admin.logo.size")}</span><span className="tabular-nums text-neutral-400">{t("admin.logo.sizeMax", { size: topLogo.size, px: Math.round(LOGO_MAX * topLogo.size / 100) })}</span></span>
                  <input type="range" min={LIMITS.top.size[0]} max={LIMITS.top.size[1]} step="1" value={topLogo.size} onChange={(e) => setTopLogo((t) => ({ ...t, size: +e.target.value }))} className="w-full accent-amber-400" />
                </label>
              </div>
            )}
          </div>
          <div className="mt-4 pt-3 border-t border-neutral-700">
            <div className="text-sm font-medium mb-2">{t("admin.preview.title")}</div>
            <div className="grid gap-3 sm:grid-cols-2 max-w-2xl">
              {[["verse", t("admin.preview.verse")], ["idle", t("admin.preview.idle")]].map(([k, label]) => (
                <div key={k}>
                  <div className="text-xs text-neutral-400 mb-1">{label}</div>
                  <div className="relative aspect-video w-full rounded-lg overflow-hidden border border-neutral-600 bg-black">
                    <ScreenPreview v={k === "verse" ? SAMPLE_VERSE : null} bg={draftBg} theme={draftTheme} layout="full" cfg={{ ...dset, top: topLogo }} logo={logo} textColor={textColor} />
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button type="button" onClick={applyAll} disabled={!dirty}
                className="rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-40 disabled:pointer-events-none text-black font-medium text-sm px-5 py-2 active:scale-95 transition duration-100">{t("admin.apply")}</button>
              {dirty && <button type="button" onClick={resetDraft} className="rounded-lg bg-neutral-700 hover:bg-neutral-600 text-sm px-4 py-2">{t("common.cancel")}</button>}
              <span className={`text-xs ${dirty ? "text-amber-300" : "text-green-400"}`}>{dirty ? t("admin.dirty") : t("admin.clean")}</span>
            </div>
          </div>
          <p className="text-xs text-neutral-500 mt-3">{t("admin.sharedNote")}</p>
        </section>
          )}

          {section === "affichage" && (
        <section className={card}>
          <h2 className="font-medium mb-1">{t("admin.display.title")}</h2>
          <p className="text-sm text-neutral-400 mb-3">{t("admin.display.desc", { link: "\u0000" }).split("\u0000").flatMap((part, n) => (n ? [<a key="open" href={`/display?k=${token}`} target="_blank" className="text-amber-400 hover:underline">{t("admin.display.open")}</a>, part] : [part]))}</p>
          <DisplaySettings standalone settings={dset} logo={applied.logo} onSettings={changeSettings} />
          <p className="text-xs text-neutral-500 mt-4">{t("admin.sharedNote")}</p>
        </section>
          )}

          {section === "tuto" && <Tuto card={card} />}

          {section === "eglise" && (
        <section className={card}>
          <h2 className="font-medium mb-3">{t("admin.church.title")}</h2>
          <form onSubmit={saveInfo} className="mb-4 max-w-sm space-y-2 border-b border-neutral-700 pb-4">
            <label className="block text-sm">{t("admin.church.name")}
              <input required maxLength={120} value={info.name} onChange={(e) => setInfo({ ...info, name: e.target.value })} className={field + " mt-1"} />
            </label>
            <label className="block text-sm">{t("admin.church.city")}
              <input required maxLength={80} value={info.city} onChange={(e) => setInfo({ ...info, city: e.target.value })} className={field + " mt-1"} />
            </label>
            <button className="rounded-lg bg-amber-400 hover:bg-amber-300 text-black font-medium text-sm px-4 py-2">{t("common.save")}</button>
            {infoSaved && <span className="ml-3 text-xs text-green-400">{t("admin.lang.saved")}</span>}
          </form>
          <h3 className="text-sm font-medium mb-1">{t("admin.country.title")}</h3>
          <p className="text-sm text-neutral-400 mb-3">{t("admin.country.desc")}</p>
          <div className="grid max-w-sm">
            <CountrySelect value={country} onChange={changeCountry} className={field} panelClass="left-0 w-full" />
          </div>
          {countrySaved && <p className="mt-2 text-xs text-green-400">{t("admin.lang.saved")}</p>}
        </section>
          )}

          {section === "eglise" && (
        <section className={card + " mt-4"}>
          <h2 className="font-medium mb-3">{t("admin.lang.title")}</h2>
          <div className="space-y-5">
            <div>
              <div className="text-sm font-medium">{t("admin.lang.mine")}</div>
              <p className="text-xs text-neutral-400 mb-2">{t("admin.lang.mineDesc")}</p>
              <div className="inline-grid grid-flow-col gap-0.5 rounded-lg bg-neutral-900 border border-neutral-700 p-0.5" role="group" aria-label={t("admin.lang.mine")}>
                {LOCALE_IDS.map((id) => (
                  <button key={id} type="button" aria-pressed={locale === id} onClick={() => locale !== id && setLocale(id)}
                    className={`rounded-md px-4 py-1.5 text-sm transition duration-100 active:scale-95 ${locale === id ? "bg-amber-400 text-black font-medium" : "text-neutral-300 hover:bg-neutral-700"}`}>{LOCALES[id]}</button>
                ))}
              </div>
            </div>
            <div className="pt-4 border-t border-neutral-700">
              <div className="text-sm font-medium">{t("admin.lang.church")}</div>
              <p className="text-xs text-neutral-400 mb-2">{t("admin.lang.churchDesc")}</p>
              <div className="flex flex-wrap items-center gap-3">
                <select value={churchLocale} className={select} onChange={async (e) => {
                  const v = e.target.value; setChurchLocale(v); setLangSaved(false);
                  const err = await saveChurchSettings(churchId, { default_locale: v });
                  if (err) setMsg(t("admin.saveFail", { msg: err.message })); else { setLangSaved(true); setTimeout(() => setLangSaved(false), 2000); }
                }}>
                  {LOCALE_IDS.map((id) => <option key={id} value={id}>{LOCALES[id]}</option>)}
                </select>
                {langSaved && <span className="text-xs text-green-400">{t("admin.lang.saved")}</span>}
              </div>
            </div>
          </div>
        </section>
          )}
          </div>
        </div>
      </div>
    </main>
  );
}
