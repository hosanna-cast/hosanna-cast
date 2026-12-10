"use client";
import { useEffect, useRef, useState } from "react";
import { openScreen } from "@/lib/screen";
import { uuid } from "@/lib/uuid";
import { DEFAULT_SETTINGS, mergeSettings, loadSettings, saveSettings, loadLogo, saveLogo, loadBgState, saveBgState } from "@/lib/displaySettings";
import { useWakeLock } from "@/lib/useWakeLock";
import { useT } from "@/lib/i18n/client";
import Screen from "./Screen";
import CameraBg from "./CameraBg";

// messages dont l'écran confirme la réception à la console (sans confirmation, elle renvoie l'état complet)
const ACKED = new Set(["show", "update", "clear", "blank", "snapshot"]);

export default function Display() {
  const tr = useT();
  const [v, setV] = useState(null);
  const [blank, setBlank] = useState(false);
  const [wall, setWall] = useState(false);              // « Fond » : on montre le fond d'écran à la place du contenu
  const [bg, setBg] = useState(null);                     // fond d'écran (image / couleur) choisi dans l'Administration
  const [theme, setTheme] = useState(null);               // thème (Rubis, Océan…) choisi dans l'Administration
  const [layout, setLayout] = useState("full");           // « full » plein écran, « band » bandeau en bas (temps de prière, direct)
  const [transparent, setTransparent] = useState(false);  // /display?k=…&transparent=1 : fond transparent, pour OBS / vMix
  const [textColor, setTextColor] = useState("#ffffff");   // couleur du texte
  const [forcedMute, setForcedMute] = useState(false);     // le navigateur a bloqué le son : un clic sur la page le réactive
  const [cfg, setCfg] = useState(DEFAULT_SETTINGS);     // réglages bandeau / plein écran envoyés par la console
  const [logo, setLogo] = useState(null);                 // logo (PNG transparent) envoyé par la console
  const [camera, setCamera] = useState(false);            // /display?k=…&camera=1 : caméra en fond + bandeau (direct sans OBS)
  const [camOff, setCamOff] = useState(false);            // ✖ : caméra coupée
  const stopCam = () => { setCamOff(true); window.close(); };   // le navigateur ne ferme que les onglets ouverts par un script : sinon on affiche l'écran « arrêtée »
  const vid = useRef(null);
  const chRef = useRef(null);
  const resume = useRef({ url: null, t: 0 });              // reprise de la vidéo si l'écran noir est activé puis retiré
  useWakeLock(true);                                       // l'écran de projection ne se met jamais en veille
  const [idle, setIdle] = useState(false);                 // souris immobile : le curseur disparaît (il ne traîne pas sur la projection)
  const [isFs, setIsFs] = useState(false);
  const [debug, setDebug] = useState(false);              // /display?k=…&debug=1 : affiche ce que l'écran a reçu (wall, bg, thème)
  const [hint, setHint] = useState(true);                  // rappel « clic = plein écran », quelques secondes après l'ouverture

  // plein écran : on réessaie pendant le même clic (le 1er essai peut tomber avant que la fenêtre ait le focus)
  const [embedded, setEmbedded] = useState(false);       // chargé dans le cadre de la console : c'est elle qui gère le plein écran
  const enterFs = (tries = 3) => {
    if (window.top !== window.self || document.fullscreenElement) return;
    const p = document.documentElement.requestFullscreen?.({ navigationUI: "hide" });
    if (p && p.catch) p.catch(() => { if (tries > 1) setTimeout(() => enterFs(tries - 1), 150); });
  };
  const toggleFs = () => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    else enterFs();
  };
  useEffect(() => {
    let t;
    const wake = () => { setIdle(false); clearTimeout(t); t = setTimeout(() => setIdle(true), 2500); };
    const onFs = () => { const on = !!document.fullscreenElement; setIsFs(on); if (on) { try { window.opener?.postMessage({ hc: "fs-ok" }, location.origin); } catch {} } };
    const onKey = (e) => { if ((e.key === "f" || e.key === "F") && !e.ctrlKey && !e.metaKey && !e.altKey) toggleFs(); };
    // un seul geste (clic ou touche) n'importe où dans la fenêtre : plein écran (les navigateurs l'exigent)
    const first = () => { if (!document.fullscreenElement && !/[?&](transparent|camera)=1/.test(location.search)) enterFs(); };
    // la console (qui m'a ouvert par un clic) me délègue le geste : plein écran sans clic dans cette fenêtre
    const onMsg = (e) => { if (e.origin === location.origin && e.data?.hc === "fs") enterFs(); };
    window.addEventListener("message", onMsg);
    try { window.opener?.postMessage({ hc: "ready" }, location.origin); } catch {}
    wake();
    first();                                            // tentative immédiate (réussit si la fenêtre a été ouverte par un clic de la console)
    const hintTimer = setTimeout(() => setHint(false), 9000);
    window.addEventListener("mousemove", wake);
    window.addEventListener("keydown", onKey);
    for (const ev of ["pointerdown", "mouseup", "click", "touchend", "keydown"]) window.addEventListener(ev, first);
    document.addEventListener("fullscreenchange", onFs);
    return () => { window.removeEventListener("message", onMsg); clearTimeout(t); clearTimeout(hintTimer); window.removeEventListener("mousemove", wake); window.removeEventListener("keydown", onKey); for (const ev of ["pointerdown", "mouseup", "click", "touchend", "keydown"]) window.removeEventListener(ev, first); document.removeEventListener("fullscreenchange", onFs); };
  }, []);

  useEffect(() => {
    // /display?k=<jeton> : le jeton est dans le lien « Écran » de la console (copiable pour un autre appareil)
    const qs = new URLSearchParams(window.location.search);
    const token = qs.get("k");
    setDebug(qs.get("debug") === "1");
    setEmbedded(window.top !== window.self);
    // l'écran de projection garde son fond d'origine : pas de dégradé bleu/turquoise de la plateforme
    document.body.style.backgroundImage = "none";
    if (qs.get("transparent") === "1") {
      setTransparent(true);
      document.documentElement.style.background = "transparent";
      document.body.style.background = "transparent";
    }
    if (qs.get("camera") === "1") setCamera(true);
    const cached = loadBgState();
    if (cached) { setBg(cached.bg); setTheme(cached.theme); if (cached.textColor) setTextColor(cached.textColor); }
    setCfg(loadSettings());                          // dernière version reçue, gardée sur cet appareil (avant que la console réponde)
    setLogo(loadLogo());
    const ch = openScreen(token, (m) => {
      if (ACKED.has(m.type)) requestAnimationFrame(() => chRef.current?.postMessage({ type: "ack", ref: m.mid }));
      // état complet : à l'ouverture, après une coupure internet, ou quand la console n'a pas eu de confirmation.
      // L'écran ne dépend donc plus d'un message passé : recharger la page ne le laisse plus vide.
      if (m.type === "snapshot") {
        setBg(m.bg || null);
        setWall(!!m.wall);
        setTheme(m.theme || null);
        setTextColor(m.textColor || "#ffffff");
        saveBgState(m.bg, m.theme, m.textColor || "#ffffff");
        if (m.settings) { const c = mergeSettings(m.settings); setCfg(c); saveSettings(c); }
        setLayout(m.layout === "band" ? "band" : "full");
        setBlank(!!m.blank);
        setV(m.shown || null);
        return;
      }
      if (m.type === "settings") { const c = mergeSettings(m.settings); setCfg(c); saveSettings(c); return; }
      if (m.type === "logo") { setLogo(m.logo || null); saveLogo(m.logo || null); return; }
      if (m.type === "layout") { setLayout(m.mode === "band" ? "band" : "full"); return; }
      if (m.type === "wall") { setWall(!!m.on); return; }
      if (m.type === "bg") { setBg(m.bg || null); setTheme(m.theme || null); setTextColor(m.textColor || "#ffffff"); saveBgState(m.bg, m.theme, m.textColor || "#ffffff"); return; }
      if (m.type === "show") { resume.current = { url: null, t: 0 }; setWall(false); setV(m); }   // l'écran noir reste noir : seul « Noir » / Ctrl+E le désactive
      if (m.type === "update") { setWall(false); setV(m); }            // changement de version : l'écran noir reste noir
      if (m.type === "clear") setV(null);
      if (m.type === "blank") setBlank((b) => (m.on === undefined ? !b : m.on));   // « on » explicite : deux opérateurs ne se contredisent plus
      if (m.type === "media") {                    // commandes de la vidéo envoyées par la console
        const el = vid.current;
        if (!el) return;
        if (m.cmd === "toggle") { if (el.paused) el.play().catch(() => {}); else el.pause(); }
        else if (m.cmd === "restart") { el.currentTime = 0; el.play().catch(() => {}); }
        else if (m.cmd === "mute") el.muted = true;
        else if (m.cmd === "unmute") { el.muted = false; setForcedMute(false); }
      }
    }, {
      role: "display",
      me: { id: uuid(), name: tr("dp.screenName"), role: "display" },          // présence : la console sait qu'un écran est connecté
      onReady: () => chRef.current?.postMessage({ type: "display?" }),   // (re)connexion internet : on redemande l'état complet
    });
    chRef.current = ch;
    ch.postMessage({ type: "display?" });            // l'écran vient de s'ouvrir : on demande l'état complet (verset, noir, fond, réglages)
    return () => ch.close();
  }, []);

  // vidéo : démarre toute seule ; si le navigateur refuse le son, elle démarre sans son (un clic le réactive)
  // la console sait ainsi si la vidéo joue vraiment (et pourquoi pas)
  const report = (status) => { if (!/[?&]camera=1/.test(location.search)) chRef.current?.postMessage({ type: "mediaStatus", status }); };   // le direct ne parle pas à la place du projecteur
  const media = !blank && v?.kind === "media" && v.mediaType === "video";
  useEffect(() => {
    const el = vid.current;
    if (!media || !el) return;
    el.muted = false;
    el.play().catch(() => {
      el.muted = true;
      setForcedMute(true);
      report("muted");
      el.play().catch(() => {});
    });
  }, [media, v?.url]);

  const unmute = () => {
    const el = vid.current;
    if (!forcedMute || !el) return;
    el.muted = false;
    setForcedMute(false);
    if (el.paused) el.play().catch(() => {});
  };

  if (camOff) return (
    <div className="fixed inset-0 flex flex-col items-center justify-center gap-4 bg-neutral-900 text-white text-center p-6">
      <p className="text-xl">📷 {tr("dp.camStopped")}</p>
      <p className="text-neutral-400">{tr("dp.camCloseTab")}</p>
      <button type="button" onClick={() => setCamOff(false)} className="rounded-lg bg-amber-400 text-black font-medium px-4 py-2">{tr("dp.camRestart")}</button>
    </div>
  );

  return (
    <div className="fixed inset-0" style={idle ? { cursor: "none" } : undefined}
         onClick={unmute}>
      {camera && <CameraBg hideControls={idle} onStop={stopCam} />}
      <Screen v={v} blank={blank} wall={wall} bg={bg} theme={theme} layout={camera ? "band" : layout} cfg={cfg} logo={logo} textColor={textColor}
              transparent={transparent || camera} txtRef={null} vidRef={vid} resume={resume} forcedMute={forcedMute} report={report} />
      {debug && (
        <pre className="absolute top-2 left-2 z-50 max-w-[90vw] overflow-hidden rounded bg-black/80 text-green-300 text-xs p-2 pointer-events-none select-none">
{`wall=${wall}  blank=${blank}  layout=${layout}  v=${v ? (v.kind || "verse") + ":" + (v.ref || "") : "null"}
bg=${bg ? bg.type + ":" + String(bg.value).slice(0, 24) : "null"}  theme=${theme || "null"}  text=${textColor}`}
        </pre>
      )}
      {hint && !isFs && !transparent && !camera && !embedded && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/70 text-white/70 text-xs px-3 py-1 pointer-events-none select-none">
          {tr("dp.fsHint")}
        </div>
      )}
    </div>
  );
}
