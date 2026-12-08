"use client";
// Onglet « Tuto » : passer en direct, avec ou sans OBS
import { useLocale } from "@/lib/i18n/client";

const TUTO = {
  fr: {
    title: "Tutoriel : passer en direct",
    intro: "À lire avant le culte. Faites toujours un essai (YouTube en « Non répertorié ») avant un vrai direct.",
    parts: [
      ["🎥 Sans OBS (lien caméra)", [
        "Sur l’ordinateur du direct, branchez la caméra (USB, ou caméscope avec une carte de capture).",
        "Dans la console, ouvrez le menu et cliquez sur « Copier le lien caméra ».",
        "Collez le lien dans Chrome et autorisez la caméra.",
        "Plusieurs caméras ? Bougez la souris et choisissez la bonne en haut à droite.",
        "Zoom ou Meet : partagez cet onglet, avec le son.",
        "YouTube : lancez un direct « Webcam », puis partagez cet onglet.",
        "À la fin : arrêtez le partage et le direct, puis cliquez sur « Fermer » ou fermez l’onglet.",
      ]],
      ["🎬 Avec OBS : installation (une seule fois)", [
        "Installez OBS Studio.",
        "Sources > + > Périphérique de capture vidéo : choisissez la caméra.",
        "Dans la console, cliquez sur « Copier le lien pour la diffusion ».",
        "Sources > + > Navigateur : collez le lien, 1920 × 1080, cochez « Contrôler l’audio via OBS ». Placez cette source au-dessus de la caméra.",
        "Paramètres > Audio : choisissez le micro ou la table de mixage.",
        "Paramètres > Flux : choisissez YouTube et connectez votre compte. Activez à l’avance le direct sur la chaîne (jusqu’à 24 h).",
        "Zoom ou Meet : « Démarrer la caméra virtuelle », puis choisissez « OBS Virtual Camera » dans la réunion.",
      ]],
      ["▶️ Avec OBS : à chaque culte", [
        "Ouvrez OBS et vérifiez l’image et le son.",
        "Projetez un verset en mode bandeau pour vérifier qu’il apparaît.",
        "Cliquez sur « Commencer le streaming », puis « Arrêter le streaming » à la fin.",
      ]],
      ["🛠️ En cas de problème", [
        "Caméra indisponible : autorisez-la dans le navigateur et fermez les autres logiciels qui l’utilisent.",
        "Verset absent dans OBS : double-cliquez sur la source Navigateur, puis « Actualiser le cache de la page actuelle ».",
        "Pas de son : vérifiez le mélangeur audio d’OBS, ou l’option de partage du son.",
      ]],
    ],
  },
  en: {
    title: "Tutorial: going live",
    intro: "Read this before the service. Always do a test run (YouTube set to “Unlisted”) before a real stream.",
    parts: [
      ["🎥 Without OBS (camera link)", [
        "On the streaming computer, plug in the camera (USB, or a camcorder with a capture card).",
        "In the console, open the menu and click “Copy the camera link”.",
        "Paste the link into Chrome and allow the camera.",
        "Several cameras? Move the mouse and pick the right one at the top right.",
        "Zoom or Meet: share this tab, with sound.",
        "YouTube: start a “Webcam” live stream, then share this tab.",
        "When you’re done: stop sharing and end the stream, then click “Close” or close the tab.",
      ]],
      ["🎬 With OBS: setup (only once)", [
        "Install OBS Studio.",
        "Sources > + > Video Capture Device: choose the camera.",
        "In the console, click “Copy broadcast link”.",
        "Sources > + > Browser: paste the link, 1920 × 1080, tick “Control audio via OBS”. Put this source above the camera.",
        "Settings > Audio: choose the microphone or mixing desk.",
        "Settings > Stream: choose YouTube and connect your account. Enable live streaming on the channel in advance (up to 24 h).",
        "Zoom or Meet: “Start Virtual Camera”, then pick “OBS Virtual Camera” in the meeting.",
      ]],
      ["▶️ With OBS: every service", [
        "Open OBS and check picture and sound.",
        "Project a verse in lower-third mode to check it shows up.",
        "Click “Start Streaming”, then “Stop Streaming” at the end.",
      ]],
      ["🛠️ If something goes wrong", [
        "Camera unavailable: allow it in the browser and close other apps using it.",
        "Verse missing in OBS: double-click the Browser source, then “Refresh cache of current page”.",
        "No sound: check the OBS audio mixer, or the share-audio option.",
      ]],
    ],
  },
};

export default function Tuto({ card }) {
  const d = TUTO[useLocale()] || TUTO.fr;
  return (
    <section className={card}>
      <h2 className="font-medium mb-1">{d.title}</h2>
      <p className="text-sm text-neutral-400 mb-3">{d.intro}</p>
      {d.parts.map(([title, steps], i) => (
        <details key={title} open={i === 0} className="border-t border-neutral-700 py-3">
          <summary className="cursor-pointer text-sm font-medium text-amber-300">{title}</summary>
          <ol className="mt-2 list-decimal pl-5 space-y-1.5 text-sm text-neutral-300">{steps.map((s) => <li key={s}>{s}</li>)}</ol>
        </details>
      ))}
    </section>
  );
}
