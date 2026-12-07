// Les 5 ambiances de fond des versets bibliques (choix dans Administration → Fond).
// Un fond « thème » est enregistré comme { type: "theme", value: "<id>" } : il circule comme n'importe quel autre fond.
// Par défaut (aucun fond choisi) : « ocean ».
export const DEFAULT_THEME = "ocean";

export const THEMES = {
  ocean:  { b: ["#7fb2f8", "#3b72ea", "#1142c8", "#0d38b4"], glow: "rgba(16,150,150,.75)", veil: "#19cd8c", veilOp: 0.6,  p: ["#081f4d", "#0a2b66", "#123c80"], acc: "#ffe14d", mk: "#0b1d4f", flare: 0.5 },
  ruby:   { b: ["#f08a8f", "#d63a52", "#9c1236", "#6d0b25"], glow: "rgba(255,140,40,.65)", veil: "#ff9a3c", veilOp: 0.6,  p: ["#2e0612", "#4a0a1e", "#661230"], acc: "#ffd166", mk: "#3a0714", flare: 0.5 },
  forest: { b: ["#8fe0b4", "#25a56d", "#0b7a4d", "#07553a"], glow: "rgba(200,224,74,.6)",  veil: "#d4e84a", veilOp: 0.55, p: ["#04261a", "#06382a", "#0b4a37"], acc: "#ffe14d", mk: "#052a1c", flare: 0.5 },
  gold:   { b: ["#6b7280", "#3a4150", "#1d2230", "#0e1119"], glow: "rgba(217,165,58,.55)", veil: "#e0ae45", veilOp: 0.5,  p: ["#05060a", "#0b0d14", "#161a24"], acc: "#f5c75a", mk: "#1a1405", flare: 0.4 },
  orchid: { b: ["#ffc4ea", "#e45cc2", "#a041d2", "#5b2aa8"], glow: "rgba(255,80,165,.7)",  veil: "#ff7fcf", veilOp: 0.6,  p: ["#220833", "#35104f", "#4b1a6c"], acc: "#ffe14d", mk: "#2a0a3c", flare: 0.5 },
};
export const THEME_IDS = Object.keys(THEMES);

// fond « thème » prêt à être enregistré / envoyé à l'écran
export const THEME_BG = Object.fromEntries(THEME_IDS.map((id) => [id, { type: "theme", value: id }]));
export const themeOf = (id) => THEMES[id] || THEMES[DEFAULT_THEME];

// dégradé de base du thème (miniatures, aperçu, fond des chants et notes quand un thème est choisi)
export const themeCss = (id) => {
  const t = themeOf(id);
  return `radial-gradient(ellipse 40% 45% at 100% 100%,${t.glow},transparent 70%), linear-gradient(100deg,${t.b[0]} 0%,${t.b[1]} 28%,${t.b[2]} 60%,${t.b[3]} 100%)`;
};

// deux fonds sont identiques : même objet, ou même thème
export const sameBg = (a, b) => a === b || (!!a && !!b && a.type === "theme" && b.type === "theme" && a.value === b.value);
