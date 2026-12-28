"use client";
// Rendu de l'écran de projection. UN SEUL code, utilisé par :
//  - /display (l'écran réel)           → <Screen … />
//  - l'aperçu de la console (/control) → <ScreenPreview … />  (même rendu, réduit dans un cadre 16/9)
// Toutes les tailles sont en cqw / cqh (relatives à l'écran), donc identiques à toute échelle.
import { useLayoutEffect, useRef, useState, useEffect } from "react";
import { bgStyle } from "../control/Backgrounds";
import { RichText } from "@/lib/bold";
import ColsText from "@/lib/ColsText";
import { useT } from "@/lib/i18n/client";
import { Poppins } from "next/font/google";
import { VerseBackdrop, VerseRef, VerseLogo, markStyle, versionName } from "./VerseTheme";
import { DEFAULT_THEME, THEMES, themeOf, themeCss } from "@/lib/verseThemes";

const poppins = Poppins({ subsets: ["latin"], weight: ["500", "600", "700", "800"], display: "swap" });

export const VIRTUAL_W = 1920, VIRTUAL_H = 1080;   // taille de l'écran virtuel de l'aperçu

export default function Screen({
  v: vIn, blank = false, wall = false, bg = null, theme = null, layout = "full", cfg, logo = null, textColor = "#ffffff",
  transparent = false, preview = false,
  txtRef, vidRef, resume, forcedMute = false, report = () => {},
}) {
  const tr = useT();
  // « Fond » ou « Effacer » : on montre le fond d'écran (l'image), pas le contenu
  const v = wall ? null : vIn;
  const box = useRef(null);
  const txt = useRef(null);
  const setTxt = (el) => { txt.current = el; if (txtRef) txtRef.current = el; };

  // THÈME (Rubis, Océan, Forêt, Nuit, Orchidée) = habillage complet des versets (dégradé, voile, panneau, référence, logo, texte).
  // FOND D'ÉCRAN (image ou couleur) = ce qu'on voit quand il n'y a rien à projeter (démarrage, « Effacer », bouton « Fond »).
  const themeId = THEMES[theme] ? theme : DEFAULT_THEME;
  // texte rapide (v.free) : même habillage que le thème, sans aucune référence
  const free = !!v?.free;
  const themed = !transparent && layout !== "band" && !blank && !!v && (free || (!v.kind && !!v.ref));
  const themedBand = layout === "band" && !blank && !!v && (free || (!v.kind && !!v.ref));   // bandeau « Scène » (versets bibliques)
  // « Fond » (wall) : UNIQUEMENT le fond d'écran (image / couleur) en plein écran. Ni panneau du thème, ni logo, ni verset.
  // Si aucun fond d'écran n'est appliqué, on montre le simple dégradé du thème (sans panneau ni logo), jamais un écran noir.
  // Rien à projeter (démarrage, « Effacer ») : on montre le FOND D'ÉCRAN seul (image / couleur, sinon le dégradé du thème), jamais le modèle du verset.
  const plainBg = bg || { type: "theme", value: themeId };        // fond des chants, notes, bandeau… : l'image si elle existe, sinon le thème

  // téléphone tourné / fenêtre redimensionnée : on recalcule la taille du texte
  const [resized, setResized] = useState(0);
  useEffect(() => {
    const f = () => setResized((n) => n + 1);
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);

  // ajuste la taille du texte pour qu'il tienne toujours à l'écran
  useLayoutEffect(() => {
    if (!v || blank || v.kind === "media" || !txt.current || !box.current) return;
    const H = preview ? VIRTUAL_H : window.innerHeight;
    let size = layout === "band" ? Math.min(120, Math.round(52 * cfg.band.height / 20)) : cfg.full.maxFont;
    const W = preview ? VIRTUAL_W : window.innerWidth;
    if (themed && W < H) size = Math.min(size, Math.round(W * (v.cols ? 0.045 : 0.065)));   // téléphone debout
    if (themed || themedBand) size = Math.min(size, Math.round(H * (v.cols ? 0.05 : 0.065)));   // comparaison : 2 colonnes, texte un peu plus petit
    txt.current.style.fontSize = size + "px";
    const cs = getComputedStyle(box.current);
    const room = box.current.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0);
    const start = size;
    const kMax = start <= 18 ? 0 : Math.ceil((start - 18) / 3);
    let lo = 0, hi = kMax;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      txt.current.style.fontSize = start - 3 * mid + "px";
      if (txt.current.scrollHeight <= room) hi = mid; else lo = mid + 1;
    }
    txt.current.style.fontSize = start - 3 * lo + "px";
  }, [v, blank, layout, cfg, logo, themed, themedBand, preview, wall, resized]);

  const bandFg = textColor;
  const shadow = "0 0.2cqh 0.8cqh rgba(0,0,0,0.85), 0 0 0.3cqh rgba(0,0,0,0.9)";
  const band = layout === "band" && !blank && v && v.kind !== "media";
  const B = cfg.band, F = cfg.full;
  // Bandeau « Scène » (themedBand) : versets bibliques seulement, les chants, notes et colonnes gardent l'ancien bandeau.
  // Barre brillante presque pleine largeur (couleurs du thème, liseré argenté), petite étiquette de référence
  // au-dessus à droite, verset centré en Poppins avec mots surlignés. B.height = hauteur de la barre.
  const bandLogo = false;
  const fullLogo = false;
  const logoLeft = B.logoSide === "left";
  const logoShownByLayout = band ? bandLogo : (fullLogo && v && v.kind !== "media");
  // logo « fond d'écran » : il disparaît avec le fond
  const bgLogo = logo && !blank && !wall && !!v && !logoShownByLayout && !themed && !(v && v.kind === "media");
  const vAlign = { top: "items-start", center: "items-center", bottom: "items-end" }[F.valign];
  const fadeOn = cfg.fade > 0 && !preview;
  const fadeKey = `${v?.ref}|${v?.page?.i}|${v?.text}|${v?.url}|${layout}|${blank}`;
  const fxc = fadeOn ? " hc-fade" : "";
  const fxs = fadeOn ? { animationDuration: cfg.fade + "ms" } : undefined;
  const pg = v?.page ? <span className="ml-[0.6em] text-[0.6em] opacity-70">{v.page.i + 1}/{v.page.n}</span> : null;

  return (
    <div className={`absolute inset-0 overflow-hidden ${transparent ? "" : "bg-black"} text-white`}
         style={{ containerType: "size", ...(transparent ? {} : bgStyle(blank ? null : plainBg)), color: textColor }}>
      <div className={`absolute inset-0 flex flex-col ${band ? "justify-end" : "justify-center"}`}
           style={band ? { padding: "4cqh 6cqw" } : { padding: `${F.padTop}cqh ${F.padX}cqw ${F.padBottom}cqh` }}>

        {!blank && v && v.kind === "media" && (
          <div key={`m|${v.url}`} className={"absolute inset-0 bg-black flex items-center justify-center" + fxc} style={fxs}>
            {v.mediaType === "video" ? (
              preview ? <span style={{ fontSize: "20cqh" }}>🎬</span> : (
                <video key={v.url} ref={vidRef} src={v.url} playsInline className="max-w-full max-h-full"
                  onPlaying={() => report(vidRef?.current?.muted && forcedMute ? "muted" : "playing")}
                  onError={() => report("error")}
                  onLoadedMetadata={(e) => { if (resume && resume.current.url === v.url) e.currentTarget.currentTime = resume.current.t; }}
                  onTimeUpdate={(e) => { if (resume) resume.current = { url: v.url, t: e.currentTarget.currentTime }; }} />
              )
            ) : (
              <img key={v.url} src={v.url} alt="" referrerPolicy="no-referrer" onError={() => report("error")} className="max-w-full max-h-full object-contain" />
            )}
            {v.overlay && v.overlay.text && (
              <div className="absolute inset-x-0 bottom-0 flex justify-center" style={{ padding: "4cqh 6cqw" }}>
                <div className="max-w-full rounded-[2.2cqh] px-[2.5cqw] py-[2cqh] text-center" style={{ background: "rgba(0,0,0,0.72)", color: "#ffffff", maxHeight: "50cqh", overflow: "hidden" }}>
                  <p className="font-serif leading-snug whitespace-pre-line" style={{ fontSize: v.overlay.text.length < 120 ? "4.6cqh" : v.overlay.text.length < 260 ? "3.8cqh" : "3cqh" }}>{v.overlay.text}</p>
                  <div className="mt-[1cqh] font-semibold" style={{ fontSize: "3cqh", color: "#fbbf24" }}>{v.overlay.ref} {v.overlay.version ? <span className="opacity-60 text-[2.2cqh]">{v.overlay.version}</span> : null}</div>
                </div>
              </div>
            )}
            {forcedMute && !preview && v.mediaType === "video" && (
              <span className="absolute bottom-3 right-4 rounded-full bg-black/60 text-white/80 text-xs px-3 py-1">{tr("dp.unmute")}</span>
            )}
          </div>
        )}

        {bgLogo && (
          <img src={logo} alt="" draggable={false} className="absolute w-auto h-auto object-contain pointer-events-none select-none"
               style={{ top: "2cqh", [cfg.top.side === "left" ? "left" : "right"]: "2cqw", maxWidth: `${250 * cfg.top.size / 100}px`, maxHeight: `${250 * cfg.top.size / 100}px` }} />
        )}

        {band && !themedBand && (
          <div key={fadeKey} className={"mb-[1cqh]" + fxc} style={fxs}>
            <div className={`flex mb-[1cqh] ${v.cols ? "justify-center" : bandLogo && !logoLeft ? "justify-start" : "justify-end"}`}>
              <span className={`rounded-[0.8cqh] px-[1.4cqw] py-[0.5cqh] text-[2.6cqh] font-medium ${v.ref && !free ? "" : "hidden"}`} style={{ color: v.cols ? "#fbbf24" : bandFg, textShadow: shadow }}>
                {v.ref} {v.version && !v.cols ? <span className="opacity-60 text-[2.1cqh]">{v.version}</span> : null}{pg}
              </span>
            </div>
            <div className={`relative flex items-stretch gap-[2cqw] rounded-[2.2cqh] px-[2.5cqw] ${logoLeft ? "" : "flex-row-reverse"}`}
                 style={{ color: bandFg, textShadow: shadow, height: `${B.height}cqh` }}>
              <div ref={box} className="flex-1 min-w-0 h-full overflow-hidden flex items-center py-[1.5cqh]">
                {v.kind === "chant" ? (
                  <p ref={setTxt} className="w-full text-center font-sans font-bold leading-[1.25] whitespace-pre-line">{v.text}</p>
                ) : (
                  <p ref={setTxt} className={`w-full leading-snug font-serif whitespace-pre-line ${v.kind === "slide" ? "text-center" : ""}`}>{v.cols ? <ColsText cols={v.cols} /> : <RichText text={v.text} bold={v.bold} under={v.under} hue={v.hue} />}</p>
                )}
              </div>
            </div>
          </div>
        )}

        {themedBand && (() => {
          const t = themeOf(themeId);
          const name = versionName(v.version);
          const r1 = Math.min(5, Math.round(B.height * 17) / 100);      // arrondi du coin haut gauche
          const r2 = Math.min(5.6, Math.round(B.height * 19) / 100);    // arrondi du coin bas droit
          const radii = `${r1}cqh 0.4cqh ${r2}cqh 0`;
          const mk = { ...markStyle(themeId), padding: "0.08em 0.3em", borderRadius: "0.3em", boxShadow: "inset 0 0 0 1px rgba(0,0,0,.25)" };
          return (
            <div key={fadeKey} className={"absolute" + fxc} style={{ left: "1.5cqw", right: "1.5cqw", bottom: "6cqh", height: `${B.height}cqh`, fontFamily: poppins.style.fontFamily, ...(fxs || {}) }}>
              {/* liseré argenté (visible sous la barre et dans l'arrondi du coin bas droit) */}
              <div className="absolute inset-0" style={{ borderRadius: radii, background: "linear-gradient(90deg,#787a7d,#a2a3a7 40%,#3c3c3e 58%,#a0a1a5 75%,#8d8e92)" }} />
              {/* barre brillante aux couleurs du thème */}
              <div className="absolute overflow-hidden" style={{ left: 0, right: 0, top: 0, height: "calc(100% - 1.4cqh)", borderRadius: `${r1}cqh 0.4cqh ${r2 - 0.3}cqh 0`, background: `linear-gradient(180deg,${t.b[0]} 0%,${t.b[1]} 9%,${t.b[2]} 42%,${t.b[3]} 85%,${t.b[2]} 100%)` }}>
                <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse 45% 22% at 50% 100%,rgba(255,255,255,.2),transparent), radial-gradient(ellipse 25% 40% at 100% 100%,rgba(0,0,0,.4),transparent)" }} />
              </div>
              {/* étiquette de la référence : petite, au-dessus à droite, séparée de la barre par un espace */}
              {!free && <div className="absolute flex flex-col items-center text-center" style={{ right: 0, bottom: "calc(100% + 1.2cqh)", minWidth: "22cqw", maxWidth: "40cqw", boxSizing: "border-box", padding: "1cqh 2.5cqw", background: `linear-gradient(180deg,${t.p[2]},${t.p[1]})`, border: "0.3cqh solid rgba(255,255,255,.2)", borderBottom: 0, borderRadius: "3.5cqh 3.5cqh 0 0", color: "#fff" }}>
                <div style={{ fontSize: "3.4cqh", fontWeight: 500, lineHeight: 1.15 }}>{v.ref}{pg}</div>
                {v.version ? <div style={{ fontSize: "2.3cqh", fontWeight: 500, lineHeight: 1.25, color: "rgba(255,255,255,.9)" }}>({v.version}){name ? ` ${name}` : ""}</div> : null}
              </div>}
              {/* verset centré */}
              <div ref={box} className="absolute flex items-center justify-center overflow-hidden" style={{ left: "4%", right: "4%", top: "3%", bottom: "calc(1.4cqh + 3%)" }}>
                <p ref={setTxt} className="w-full text-center whitespace-pre-line" style={{ fontFamily: poppins.style.fontFamily, fontWeight: 500, lineHeight: 1.42, color: bandFg, textShadow: "0 0.3cqh 0.9cqh rgba(0,0,0,.5)" }}>
                  {v.cols ? <ColsText cols={v.cols} accent={t.acc} /> : <RichText text={v.text} bold={v.bold} under={v.under} hue={v.hue} mark={mk} />}
                </p>
              </div>
            </div>
          );
        })()}

        {!themed && !band && !blank && v && v.kind === "chant" && (
          <div key={fadeKey} className={"flex-1 flex flex-col min-h-0" + fxc} style={fxs}>
            <div ref={box} className={`flex-1 flex ${vAlign} justify-center min-h-0`}>
              <p ref={setTxt} className="w-full text-center font-sans font-bold leading-[1.25] whitespace-pre-line">{v.text}</p>
            </div>
            {!free && <div className="text-center text-[2.2cqh] pt-[1.5cqh]">{v.ref}</div>}
          </div>
        )}

        {themed && (
          <>
            <VerseBackdrop theme={themeId} />
            <VerseLogo theme={themeId} logo={logo} />
            <div key={fadeKey} className={"absolute inset-0" + fxc} style={fxs}>
              {!free && <VerseRef theme={themeId} refText={v.ref} version={v.version} pg={pg} font={poppins.style.fontFamily} />}
              <div ref={box} className="absolute flex items-center overflow-hidden" style={{ left: "41%", right: "5.5%", top: "8%", bottom: "8%" }}>
                <p ref={setTxt} className="w-full whitespace-pre-line" style={{ fontFamily: poppins.style.fontFamily, fontWeight: 700, lineHeight: 1.42, textShadow: "0 0.3cqh 1.4cqh rgba(0,0,0,.4)" }}>
                  {v.cols ? <ColsText cols={v.cols} accent={themeOf(themeId).acc} /> : <RichText text={v.text} bold={v.bold} under={v.under} hue={v.hue} mark={markStyle(themeId)} />}
                </p>
              </div>
            </div>
          </>
        )}

        {!themed && !band && !blank && v && v.kind !== "chant" && v.kind !== "media" && (
          <div key={fadeKey} className={"flex-1 flex flex-col min-h-0" + fxc} style={fxs}>
            <div ref={box} className={`flex-1 flex ${vAlign} min-h-0`}>
              <p ref={setTxt} className={`leading-snug font-serif whitespace-pre-line ${v.kind === "slide" ? "w-full text-center" : ""}`}>{v.cols ? <ColsText cols={v.cols} /> : <RichText text={v.text} bold={v.bold} under={v.under} hue={v.hue} />}</p>
            </div>
            {v.cols
              ? <div className="text-center text-[4cqh] pt-[2cqh] font-semibold" style={{ color: "#fbbf24" }}>{v.ref}</div>
              : <div className={`text-right text-[4cqh] pt-[2cqh] ${v.ref ? "" : "hidden"}`}>{v.ref} <span className="opacity-60 text-[2.5cqh]">{v.version}</span>{pg}</div>}
          </div>
        )}
      </div>
    </div>
  );
}

// Aperçu : le même écran, rendu en 1920×1080 puis réduit pour remplir le cadre 16/9 de la console.
export function ScreenPreview(props) {
  const host = useRef(null);
  const [k, setK] = useState(0.2);
  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    const f = () => setK(el.clientWidth / VIRTUAL_W);
    f();
    const ro = new ResizeObserver(f);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={host} className="absolute inset-0 overflow-hidden rounded-[inherit]">
      <div style={{ position: "absolute", left: 0, top: 0, width: VIRTUAL_W, height: VIRTUAL_H, transform: `scale(${k})`, transformOrigin: "0 0" }}>
        <Screen {...props} preview />
      </div>
    </div>
  );
}
