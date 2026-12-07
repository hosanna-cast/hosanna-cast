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
  // « fullscreen=yes » : Chrome (autorisation « Gérer les fenêtres » accordée) ouvre la fenêtre déjà en plein écran sur l'écran visé,
  // sans geste dans la fenêtre. Les navigateurs qui ne connaissent pas l'option l'ignorent : la délégation ci-dessous prend le relais.
  const features = `popup=yes,fullscreen=yes,left=${target.left},top=${target.top},width=${target.width},height=${target.height}`;
  const w = window.open(url, name, features);        // ← sans « await » avant : le clic reste valable
  if (w) { w.focus?.(); delegateFullscreen(w); }
  return w;
}

// Quand la fenêtre dit « prête », on lui délègue le geste de l'utilisateur : elle passe en plein écran.
export function delegateFullscreen(w) {
  const t0 = Date.now();           // le geste de l'utilisateur ne vaut que ~5 s : on renvoie la délégation jusqu'à ce que la fenêtre confirme
  let timer = null;
  const stop = () => { clearInterval(timer); timer = null; window.removeEventListener("message", onMsg); };
  const send = () => { try { w.postMessage({ hc: "fs" }, { targetOrigin: location.origin, delegate: "fullscreen" }); } catch {} };
  function onMsg(e) {
    if (e.source !== w || e.origin !== location.origin) return;
    if (e.data?.hc === "fs-ok") return stop();
    if (e.data?.hc === "ready") {
      send();
      if (!timer) timer = setInterval(() => { if (Date.now() - t0 > 4800 || w.closed) stop(); else send(); }, 350);
    }
  }
  window.addEventListener("message", onMsg);
  setTimeout(stop, 20000);
}
