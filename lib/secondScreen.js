"use client";

// Ouvre l'écran de projection directement sur le 2ᵉ écran (le vidéoprojecteur), EN PLEIN ÉCRAN, sans aucun clic dans la fenêtre.
//
// Comment : les navigateurs exigent un geste de l'utilisateur pour le plein écran. Le clic fait dans la console est
// « délégué » à la fenêtre du projecteur (postMessage avec delegate: "fullscreen", Chrome / Edge 122+) : elle passe
// alors en plein écran toute seule, sur son écran.
// Pour que ça marche, la fenêtre doit être ouverte TOUT DE SUITE au clic (sans attente avant) : la liste des écrans est donc
// mémorisée à l'avance (prepareScreens, appelée au chargement de la console).
// Première utilisation seulement : Chrome demande l'autorisation « Gérer les fenêtres sur tous vos écrans » ; après l'avoir
// accordée, il suffit de cliquer une fois dans la fenêtre du projecteur. Ensuite, plus jamais.
// Ailleurs (Firefox, Safari, téléphone), on retombe sur un simple nouvel onglet.
export const canPlaceWindows = () => typeof window !== "undefined" && "getScreenDetails" in window;

let details = null;   // ScreenDetails (objet « vivant » : il suit les écrans branchés / débranchés)

// à appeler au chargement de la console : si l'autorisation est déjà accordée, on récupère les écrans sans rien demander
export async function prepareScreens() {
  if (!canPlaceWindows() || details) return;
  for (const name of ["window-management", "window-placement"]) {
    try {
      const st = await navigator.permissions.query({ name });
      if (st.state === "granted") { details = await window.getScreenDetails(); return; }
      if (st.state === "denied") return;
    } catch {}
  }
}

// Renvoie la fenêtre ouverte, ou null si on ne peut pas choisir d'écran (un seul écran, permission refusée…).
export async function openOnSecondScreen(url, name = "hosanna-display") {
  if (!canPlaceWindows()) return null;
  if (!details) {                                    // première fois : le navigateur demande l'autorisation (pas de plein écran automatique cette fois)
    try { details = await window.getScreenDetails(); } catch { return null; }
  }
  const others = details.screens.filter((s) => s !== details.currentScreen);
  const target = others.find((s) => !s.isPrimary) || others[0];                         // un 2ᵉ écran, de préférence non principal
  if (!target) return null;
  const features = `popup=yes,left=${target.left},top=${target.top},width=${target.width},height=${target.height}`;
  const w = window.open(url, name, features);        // ← sans « await » avant : le clic reste valable
  if (w) { w.focus?.(); delegateFullscreen(w); }
  return w;
}

// Quand la fenêtre dit « prête », on lui délègue le geste de l'utilisateur : elle passe en plein écran.
export function delegateFullscreen(w) {
  const onMsg = (e) => {
    if (e.source !== w || e.origin !== location.origin || e.data?.hc !== "ready") return;
    try { w.postMessage({ hc: "fs" }, { targetOrigin: location.origin, delegate: "fullscreen" }); } catch {}
  };
  window.addEventListener("message", onMsg);
  setTimeout(() => window.removeEventListener("message", onMsg), 20000);
}

// PLEIN ÉCRAN SANS CLIC : met un élément de CETTE page (le cadre qui contient /display) en plein écran sur le 2ᵉ écran.
// Le clic fait dans la console suffit (requestFullscreen({ screen }) est appelé tout de suite, dans ce même clic) :
// contrairement à une fenêtre ouverte à part, il n'y a pas de 2ᵉ geste à faire dans la fenêtre du projecteur.
// Renvoie une promesse, ou null si c'est impossible (autorisation « Gérer les fenêtres » pas encore accordée, un seul écran…).
export function fullscreenOnSecondScreen(el) {
  if (!el || !canPlaceWindows() || !details || !el.requestFullscreen) return null;
  const others = details.screens.filter((s) => s !== details.currentScreen);
  const target = others.find((s) => !s.isPrimary) || others[0];
  if (!target) return null;
  try { return el.requestFullscreen({ screen: target, navigationUI: "hide" }); } catch { return null; }
}
