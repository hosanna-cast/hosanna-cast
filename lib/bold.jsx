// Gras sur une partie du texte projeté.
// Le gras est une liste de plages [début, fin] en nombre de caractères du texte : le texte lui-même n'est jamais modifié.

export function mergeRanges(ranges) {
  const r = (ranges || []).filter(([a, b]) => b > a).map(([a, b]) => [a, b]).sort((x, y) => x[0] - y[0]);
  const out = [];
  for (const [a, b] of r) {
    const last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

// Ctrl+B : si toute la sélection est déjà en gras on l'enlève, sinon on la met en gras
export function toggleRange(ranges, s, e) {
  const r = mergeRanges(ranges);
  if (r.some(([a, b]) => a <= s && b >= e)) {
    const out = [];
    for (const [a, b] of r) {
      if (b <= s || a >= e) out.push([a, b]);
      else { if (a < s) out.push([a, s]); if (b > e) out.push([e, b]); }
    }
    return out;
  }
  return mergeRanges([...r, [s, e]]);
}

// couleur : liste de plages [début, fin, "#rrggbb"]. On remplace la couleur de la plage choisie (color = null → on l'enlève).
export function setColorRange(ranges, s, e, color) {
  const out = [];
  for (const [a, b, c] of ranges || []) {
    if (b <= s || a >= e) out.push([a, b, c]);
    else { if (a < s) out.push([a, s, c]); if (b > e) out.push([e, b, c]); }
  }
  if (color) out.push([s, e, color]);
  return out.sort((x, y) => x[0] - y[0]);
}

// gras, souligné et/ou couleur : les listes de plages peuvent se chevaucher
export function RichText({ text, bold, under, hue, mark }) {
  const b = mergeRanges(bold);
  const u = mergeRanges(under);
  const h = (hue || []).filter(([a, z]) => z > a);
  if (!b.length && !u.length && !h.length) return text;
  const inR = (r, p) => r.some(([x, y]) => p >= x && p < y);
  const colorAt = (p) => h.find(([x, y]) => p >= x && p < y)?.[2];
  const pts = [...new Set([0, text.length, ...b.flat(), ...u.flat(), ...h.flatMap(([x, y]) => [x, y])])].filter((p) => p >= 0 && p <= text.length).sort((x, y) => x - y);
  const out = [];
  for (let k = 0; k < pts.length - 1; k++) {
    const part = text.slice(pts[k], pts[k + 1]);
    const isB = inR(b, pts[k]);
    const isU = inR(u, pts[k]);
    const col = colorAt(pts[k]);
    out.push(isB || isU || col
      ? <span key={k} className={`${isB ? "font-bold" : ""} ${isU ? "underline underline-offset-[0.12em] decoration-[0.06em]" : ""}`} style={(isB && mark) || col ? { ...(isB && mark ? mark : null), ...(col ? { color: col } : null) } : undefined}>{part}</span>
      : part);
  }
  return <>{out}</>;
}
