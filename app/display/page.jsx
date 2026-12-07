"use client";
import { useEffect, useRef, useState } from "react";
import { openScreen } from "@/lib/screen";
import { uuid } from "@/lib/uuid";
import { DEFAULT_SETTINGS, mergeSettings, loadSettings, saveSettings, loadLogo, saveLogo } from "@/lib/displaySettings";
import { useWakeLock } from "@/lib/useWakeLock";
import { useT } from "@/lib/i18n/client";
import Screen from "./Screen";

// messages dont l'écran confirme la réception à la console (sans confirmation, elle renvoie l'état complet)
const ACKED = new Set(["show", "update", "clear", "blank", "snapshot"]);

export default function Display() {
  const tr = useT();
  const [v, setV] = useState(null);
  const [blank, setBlank] = useState(false);
  const [bgOn, setBgOn] = useState(true);                // fond affiché (true) ou retiré (false : fond noir uni)
  const [bg, setBg] = useState(null);                     // fond choisi dans l'Administration
  const [layout, setLayout] = useState("full");           // « full » plein écran, « band » bandeau en bas (temps de prière, direct)
  const [transparent, setTransparent] = useState(false);  // /display?k=…&transparent=1 : fond transparent, pour OBS / vMix
  const [textColor, setTextColor] = useState("#ffffff");   // couleur du texte
  const [forcedMute, setForcedMute] = useState(false);     // le navigateur a bloqué le son : un clic sur la page le réactive
  const [cfg, setCfg] = useState(DEFAULT_SETTINGS);     // réglages bandeau / plein écran envoyés par la console
  const [logo, setLogo] = useState(null);                 // logo (PNG transparent) envoyé par la console
  const vid = useRef(null);
  const chRef = useRef(null);
  const resume = useRef({ url: null, t: 0 });              // reprise de la vidéo si l'écran noir est activé puis retiré
  useWakeLock(true);                                       // l'écran de projection ne se met jamais en veille
  const [idle, setIdle] = useState(false);                 // souris immobile : le curseur disparaît (il ne traîne pas sur la projection)
  const [isFs, setIsFs] = useState(false);
  const [hint, setHint] = useState(true);                  // rappel « clic = plein écran », quelques secondes après l'ouverture

  const toggleFs = () => {
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    else document.documentElement.requestFullscreen?.().catch(() => {});
  };
  useEffect(() => {
    let t;
    const wake = () => { setIdle(false); clearTimeout(t); t = setTimeout(() => setIdle(true), 2500); };
    const onFs = () => setIsFs(!!document.fullscreenElement);
    const onKey = (e) => { if ((e.key === "f" || e.key === "F") && !e.ctrlKey && !e.metaKey && !e.altKey) toggleFs(); };
    wake();
    const hintTimer = setTimeout(() => setHint(false), 9000);
    window.addEventListener("mousemove", wake);
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFs);
    return () => { clearTimeout(t); clearTimeout(hintTimer); window.removeEventListener("mousemove", wake); window.removeEventListener("keydown", onKey); document.removeEventListener("fullscreenchange", onFs); };
  }, []);

  useEffect(() => {
    // /display?k=<jeton> : le jeton est dans le lien « Écran » de la console (copiable pour un autre appareil)
    const qs = new URLSearchParams(window.location.search);
    const token = qs.get("k");
    if (qs.get("transparent") === "1") {
      setTransparent(true);
      document.documentElement.style.background = "transparent";
      document.body.style.background = "transparent";
    }
    setCfg(loadSettings());                          // dernière version reçue, gardée sur cet appareil (avant que la console réponde)
    setLogo(loadLogo());
    const ch = openScreen(token, (m) => {
      if (ACKED.has(m.type)) requestAnimationFrame(() => chRef.current?.postMessage({ type: "ack", ref: m.mid }));
      // état complet : à l'ouverture, après une coupure internet, ou quand la console n'a pas eu de confirmation.
      // L'écran ne dépend donc plus d'un message passé : recharger la page ne le laisse plus vide.
      if (m.type === "snapshot") {
        setBg(m.bg || null);
        setBgOn(m.bgOn !== false);
        setTextColor(m.textColor || "#ffffff");
        if (m.settings) { const c = mergeSettings(m.settings); setCfg(c); saveSettings(c); }
        setLayout(m.layout === "band" ? "band" : "full");
        setBlank(!!m.blank);
        setV(m.shown || null);
        return;
      }
      if (m.type === "settings") { const c = mergeSettings(m.settings); setCfg(c); saveSettings(c); return; }
      if (m.type === "logo") { setLogo(m.logo || null); saveLogo(m.logo || null); return; }
      if (m.type === "layout") { setLayout(m.mode === "band" ? "band" : "full"); return; }
      if (m.type === "bgvis") { setBgOn(m.on !== false); return; }
      if (m.type === "bg") { setBg(m.bg || null); setTextColor(m.textColor || "#ffffff"); return; }
      if (m.type === "show") { resume.current = { url: null, t: 0 }; setV(m); }   // l'écran noir reste noir : seul « Noir » / Ctrl+E le désactive
      if (m.type === "update") setV(m);            // changement de version : l'écran noir reste noir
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
  const report = (status) => chRef.current?.postMessage({ type: "mediaStatus", status });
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

  return (
    <div className="fixed inset-0" style={idle ? { cursor: "none" } : undefined}
         onClick={() => { unmute(); if (!document.fullscreenElement && !forcedMute && !transparent) toggleFs(); }}>
      <Screen v={v} blank={blank} bgOn={bgOn} bg={bg} layout={layout} cfg={cfg} logo={logo} textColor={textColor}
              transparent={transparent} txtRef={null} vidRef={vid} resume={resume} forcedMute={forcedMute} report={report} />
      {hint && !isFs && !transparent && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/70 text-white/70 text-xs px-3 py-1 pointer-events-none select-none">
          {tr("dp.fsHint")}
        </div>
      )}
    </div>
  );
}
