// Habillage « Scène » des versets bibliques à l'écran de projection :
// fond en dégradé (5 ambiances, voir lib/verseThemes.js) avec un voile diagonal, panneau à gauche
// (référence, version, bande blanche et logo en bas), verset à droite.
import { Lora } from "next/font/google";
import ONLINE from "@/config/online-versions.json";
import { themeOf } from "@/lib/verseThemes";

const lora = Lora({ subsets: ["latin", "latin-ext"], weight: "500", style: "italic" });   // « (LSG) Louis Segond »

// nom complet de la version sous la référence (les versions locales n'ont pas de nom dans l'écran)
const LOCAL = { LSG: "Louis Segond", OST: "Ostervald", DBY: "Darby", KJV: "King James" };
export function versionName(label) {
  const l = String(label || "").trim();
  if (!l) return "";
  if (LOCAL[l.toUpperCase()]) return LOCAL[l.toUpperCase()];
  const o = ONLINE.find((x) => String(x.label).toUpperCase() === l.toUpperCase());
  return o ? o.full : "";
}

// mots mis en gras (Ctrl+B dans la console) = surlignés comme au marqueur
export const markStyle = (id) => {
  const t = themeOf(id);
  return { background: t.acc, color: t.mk, padding: "0 0.22em", borderRadius: "0.18em", textShadow: "none", WebkitBoxDecorationBreak: "clone", boxDecorationBreak: "clone" };
};

const PANEL = "polygon(0 0,40.1% 0,18.8% 100%,0 100%)";

// fond fixe (ne bouge pas quand le verset change)
export function VerseBackdrop({ theme, wallpaper = true }) {
  const t = themeOf(theme);
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none"
         style={wallpaper ? { background: `radial-gradient(ellipse 40% 45% at 100% 100%,${t.glow},transparent 70%), linear-gradient(100deg,${t.b[0]} 0%,${t.b[1]} 28%,${t.b[2]} 60%,${t.b[3]} 100%)` } : undefined}>
      {wallpaper && <svg className="absolute inset-0 w-full h-full" viewBox="0 0 960 540" preserveAspectRatio="none">
        <defs>
          <radialGradient id="vt-flare" cx="385" cy="0" r="420" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#fff" stopOpacity={t.flare} />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="vt-veil" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor={t.veil} stopOpacity="0" />
            <stop offset=".5" stopColor={t.veil} stopOpacity={t.veilOp} />
            <stop offset="1" stopColor={t.veil} stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect width="960" height="540" fill="url(#vt-flare)" />
        <polygon points="385,0 445,0 240,540 180.5,540" fill="#fff" fillOpacity=".12" />
        <polygon points="480,0 880,0 675,540 275,540" fill="url(#vt-veil)" />
      </svg>}
      <div className="absolute inset-0" style={{ clipPath: PANEL, WebkitClipPath: PANEL, background: `linear-gradient(100deg,${t.p[0]} 0%,${t.p[1]} 65%,${t.p[2]} 100%)` }}>
        <div className="absolute left-0 right-0 bottom-0" style={{ height: "12.5%", background: "#fff" }} />
      </div>
      <svg className="absolute inset-0 w-full h-full" viewBox="0 0 960 540" preserveAspectRatio="none">
        <line x1="385" y1="0" x2="180.5" y2="540" stroke="#fff" strokeOpacity=".4" strokeWidth="12" vectorEffect="non-scaling-stroke" style={{ filter: "blur(6px)" }} />
        <line x1="385" y1="0" x2="180.5" y2="540" stroke="#fff" strokeWidth="3" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  );
}

// référence alignée à gauche dans le panneau (sans fond), puis « (LSG) » et le nom de la version sur la même ligne
export function VerseRef({ theme, refText, version, pg, font }) {
  const t = themeOf(theme);
  const name = versionName(version);
  // écran étroit (téléphone debout) : les tailles suivent la largeur ; un long nom de livre rétrécit pour rester dans le panneau
  const longest = Math.max(1, ...String(refText || "").split(/\s+/).map((w) => w.length));
  return (
    <div style={{ position: "absolute", left: "3.5%", width: "29%", top: "11%", textAlign: "left", fontFamily: font }}>
      <div style={{ fontSize: `min(5.2cqh, 4.4cqw, ${(29 / (longest * 0.88)).toFixed(2)}cqw)`, fontWeight: 800, letterSpacing: ".1em", lineHeight: 1.15, color: t.acc, textTransform: "uppercase", textShadow: "0 0.3cqh 1.2cqh rgba(0,0,0,.5)" }}>
        {refText}{pg}
      </div>
      {/* « (LSG) Louis Segond » : une ligne, même police et même couleur (passe à la ligne si l'écran est étroit) */}
      {version ? (
        <div style={{ marginTop: "2.6cqh", fontFamily: lora.style.fontFamily, fontStyle: "italic", fontSize: "min(3.6cqh, 3.8cqw)", fontWeight: 500, lineHeight: 1.3, color: "rgba(255,255,255,.92)" }}>
          ({version}){name ? ` ${name}` : ""}
        </div>
      ) : null}
    </div>
  );
}

// logo : disque à anneau blanc, posé sur la bande blanche du panneau (vide tant qu'aucun logo n'est chargé)
export function VerseLogo({ theme, logo }) {
  const t = themeOf(theme);
  const d = "min(12.3cqh, 15cqw)";               // diamètre : plus petit sur un écran étroit
  return (
    <div style={{ position: "absolute", left: `calc(10.4% - ${d} / 2)`, top: `calc(89.8% - ${d} / 2)`, width: d, height: d, boxSizing: "border-box", borderRadius: "50%", background: t.p[1], border: "0.4cqh solid #fff", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      {logo ? <img src={logo} alt="" draggable={false} style={{ maxWidth: "70%", maxHeight: "70%", objectFit: "contain" }} /> : null}
    </div>
  );
}
