// Copie les dictionnaires du correcteur (Hunspell) de node_modules vers public/dict, pour que le navigateur les télécharge.
// Lancé automatiquement avant « npm run dev » et « npm run build ». Sans effet si les paquets ne sont pas installés.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const DICTS = { fr: "dictionary-fr", en: "dictionary-en" };
const out = join(process.cwd(), "public", "dict");
mkdirSync(out, { recursive: true });

for (const [lang, pkg] of Object.entries(DICTS)) {
  const dir = join(process.cwd(), "node_modules", pkg);
  let ok = true;
  for (const ext of ["aff", "dic"]) {
    const from = join(dir, `index.${ext}`);
    if (existsSync(from)) copyFileSync(from, join(out, `${lang}.${ext}`));
    else ok = false;
  }
  console.log(ok ? `✓ correcteur ${lang}` : `⚠ correcteur ${lang} : ${pkg} introuvable (lance « npm install »)`);
}
