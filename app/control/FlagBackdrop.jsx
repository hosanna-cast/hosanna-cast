"use client";
import { useEffect, useRef } from "react";
import { useLocale } from "@/lib/i18n/client";
import { findCountry, flagSrc } from "@/lib/countries";

const W = 880, H = 300;   // taille de dessin (2× la taille affichée, pour rester net)

// Drapeau « aquarelle » : bords diffus, éclaboussures, fondu vers la gauche
function paint(canvas, img) {
  let s = 9;               // graine fixe : le même dessin à chaque chargement
  const r = (a, b) => a + (b - a) * ((s = (s * 16807) % 2147483647) / 2147483647);
  const layer = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; return [c, c.getContext("2d")]; };
  const [src, sx] = layer(), [mask, k] = layer(), [out, c] = layer();
  sx.drawImage(img, W * 0.1, 0, W * 0.9, H);

  // taches d'eau
  for (let i = 0; i < 260; i++) {
    const x = r(W * 0.25, W * 1.05), y = r(H * 0.18, H * 0.82), R = r(18, 55);
    k.fillStyle = `rgba(255,255,255,${r(0.12, 0.3)})`;
    k.beginPath();
    for (let a = 0; a < 6.3; a += 0.25) { const q = R * r(0.7, 1.2); k.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    k.fill();
  }
  // éclaboussures
  for (let i = 0; i < 220; i++) {
    k.fillStyle = `rgba(255,255,255,${r(0.3, 0.8)})`;
    k.beginPath(); k.arc(r(W * 0.2, W), r(0, H), r(1, 4), 0, 7); k.fill();
  }

  c.filter = "blur(3px)"; c.drawImage(src, 0, 0); c.filter = "none";
  c.globalAlpha = 0.55; c.drawImage(src, 0, 0); c.globalAlpha = 1;
  c.globalCompositeOperation = "destination-in";
  c.drawImage(mask, 0, 0);
  const g = c.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0.08, "rgba(0,0,0,0)"); g.addColorStop(0.45, "rgba(0,0,0,.6)"); g.addColorStop(0.8, "#000");
  c.fillStyle = g; c.fillRect(0, 0, W, H);

  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, W, H);
  ctx.drawImage(out, 0, 0);
}

// Coin haut droit de l'en-tête, derrière le nom de l'église et les boutons
export default function FlagBackdrop({ country, className = "" }) {
  const locale = useLocale();
  const ref = useRef(null);
  const pays = findCountry(country);
  const code = pays?.code;

  useEffect(() => {
    if (!code) return;
    let alive = true;
    const img = new Image(640, 480);
    img.onload = () => { if (alive && ref.current) paint(ref.current, img); };
    img.src = flagSrc(code);
    return () => { alive = false; };
  }, [code]);

  if (!pays) return null;
  const label = pays[locale === "en" ? "en" : "fr"];
  return <canvas key={code} ref={ref} width={W} height={H} role="img" aria-label={label}
    className={`pointer-events-none absolute -z-10 h-[110px] w-[260px] opacity-50 sm:h-[150px] sm:w-[440px] sm:opacity-100 ${className}`} />;
}
