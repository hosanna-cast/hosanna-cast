"use client";
import { forwardRef, useCallback, useEffect, useRef, useState } from "react";
import { useLocale, useT } from "@/lib/i18n/client";

// <textarea> avec correcteur orthographique intégré au site (dictionnaires Hunspell français / anglais, hors ligne).
// Le soulignement du navigateur reste actif (clic droit) ; en plus, sans rien régler dans le navigateur, les mots inconnus sont listés sous le champ avec des propositions.
// Un clic sur une proposition remplace le mot ; ✕ l'ajoute à ton dictionnaire personnel (noms propres, etc.).
// S'utilise comme un <textarea>. Prop `bare` : pas de liste sous le champ (champs en ligne, où elle gênerait la mise en page).

const LS_KEY = "hosanna.spell.ignore";
const WORD = /[\p{L}\p{M}]+(?:['’-][\p{L}\p{M}]+)*/gu;
const MAX_SHOWN = 8;
const MAX_SUGGEST = 4;

// --- LanguageTool (grammaire + contexte : « du passe » → « du passé ») -------------------------------------------
// Service gratuit : 20 requêtes/minute/IP. Chaque navigateur appelle directement (limite par personne, pas pour tout le site),
// avec une pause après la frappe, un cache et une limite de sécurité. Si le service est indisponible : repli sur le dictionnaire local.
const LT_URL = "https://api.languagetool.org/v2/check";
const LT_PAUSE = 1000;
const ltCache = new Map();
const ltHits = [];
let ltBlockedUntil = 0;

async function checkLT(text, lang) {
  const key = `${lang}|${text}`;
  if (ltCache.has(key)) return ltCache.get(key);
  const now = Date.now();
  if (now < ltBlockedUntil) return null;
  while (ltHits.length && now - ltHits[0] > 60000) ltHits.shift();
  if (ltHits.length >= 15) return null;
  ltHits.push(now);
  const body = new URLSearchParams({
    text: text.slice(0, 18000),
    language: lang === "fr" ? "fr" : "en-US",
    disabledCategories: "TYPOGRAPHY,STYLE",                                              // pas de remarques de typographie / de style
    disabledRules: "WHITESPACE_RULE,FRENCH_WHITESPACE,UPPERCASE_SENTENCE_START,SENTENCE_WHITESPACE", // une ligne = une ligne à l'écran
  });
  const r = await fetch(LT_URL, { method: "POST", body, headers: { Accept: "application/json" } });
  if (r.status === 429) { ltBlockedUntil = Date.now() + 60000; return null; }
  if (!r.ok) return null;
  const j = await r.json();
  const res = (j.matches || [])
    .map((m) => ({ offset: m.offset, frag: text.substr(m.offset, m.length), sug: (m.replacements || []).slice(0, MAX_SUGGEST).map((x) => x.value), message: m.message || "" }))
    .filter((m) => m.frag.trim());
  if (ltCache.size > 40) ltCache.delete(ltCache.keys().next().value);
  ltCache.set(key, res);
  return res;
}


const readIgnored = () => { try { return JSON.parse(localStorage.getItem(LS_KEY) || "[]"); } catch { return []; } };
const saveIgnored = (w) => { try { localStorage.setItem(LS_KEY, JSON.stringify([...new Set([...readIgnored(), w])])); } catch {} };

// Un seul chargement par langue, partagé par tous les champs de la page
const loaders = {};
function loadSpeller(lang) {
  if (!loaders[lang]) {
    const get = (ext) => fetch(`/dict/${lang}.${ext}`).then((r) => { if (!r.ok) throw new Error(`dict ${lang}.${ext}`); return r.text(); });
    loaders[lang] = Promise.all([import("nspell"), get("aff"), get("dic")])
      .then(([mod, aff, dic]) => {
        const sp = (mod.default || mod)(aff, dic);
        readIgnored().forEach((w) => sp.add(w));
        return sp;
      })
      .catch((e) => { delete loaders[lang]; throw e; });
  }
  return loaders[lang];
}

function wordOk(sp, w) {
  if (w.length < 2) return true;
  if (w === w.toUpperCase() && w.length <= 6) return true;          // sigles (ADN, TGV…)
  if (sp.correct(w)) return true;
  const n = w.replace(/’/g, "'");
  if (n !== w && sp.correct(n)) return true;
  if (/['-]/.test(n)) {                                             // l'église, c'est-à-dire : on vérifie chaque morceau
    const parts = n.split(/(['-])/);
    for (let i = 0; i < parts.length; i += 2) {
      const p = parts[i];
      if (p.length < 2) continue;
      if (parts[i + 1] === "'" && p.length <= 6) continue;          // élision : l', d', qu', jusqu'…
      if (!sp.correct(p)) return false;
    }
    return true;
  }
  return false;
}

// Mot écrit sans accents (ete, ecole…) : on essaie les variantes accentuées qui existent au dictionnaire, en premier
const ACC = { a: "àâ", e: "éèêë", i: "îï", o: "ôö", u: "ùûü", c: "ç" };
function accentFixes(sp, w) {
  const pos = [...w].map((c, i) => (ACC[c] ? i : -1)).filter((i) => i >= 0);
  if (!pos.length || pos.length > 5) return [];
  let cands = [{ s: [...w], n: 0 }];
  for (const i of pos) {
    const next = [];
    for (const c of cands) {
      next.push(c);
      for (const v of ACC[w[i]]) { const s = [...c.s]; s[i] = v; next.push({ s, n: c.n + 1 }); }
    }
    cands = next;
  }
  return cands.filter((c) => c.n > 0).sort((a, b) => a.n - b.n).map((c) => c.s.join("")).filter((x) => sp.correct(x)).slice(0, MAX_SUGGEST);
}

function findMistakes(sp, text, lang) {
  const seen = new Set();
  const out = [];
  for (const m of text.matchAll(WORD)) {
    const w = m[0];
    if (seen.has(w)) continue;
    seen.add(w);
    if (!wordOk(sp, w)) { out.push({ w, sug: [] }); if (out.length >= MAX_SHOWN) break; }
  }
  for (const o of out) {
    try {
      const fixes = lang === "fr" ? accentFixes(sp, o.w) : [];
      o.sug = [...new Set([...fixes, ...sp.suggest(o.w)])].slice(0, MAX_SUGGEST);
    } catch {}
  }
  return out;
}

const SpellArea = forwardRef(function SpellArea({ bare, onFocus, ...props }, ref) {
  const locale = useLocale();
  const tr = useT();
  const el = useRef(null);
  const [active, setActive] = useState(false);
  const [mistakes, setMistakes] = useState([]);     // dictionnaire local (hors ligne)
  const [lt, setLt] = useState(null);                // LanguageTool (null = pas encore / indisponible)
  const [tick, setTick] = useState(0);
  const value = typeof props.value === "string" ? props.value : "";

  const setRef = (node) => { el.current = node; if (typeof ref === "function") ref(node); else if (ref) ref.current = node; };

  useEffect(() => {
    if (bare || !active) return;
    let stop = false;
    const id = setTimeout(async () => {
      try {
        const sp = await loadSpeller(locale);
        if (!stop) setMistakes(findMistakes(sp, value, locale));
      } catch { if (!stop) setMistakes([]); }          // dictionnaire introuvable : on n'affiche rien plutôt que de gêner
    }, 500);
    return () => { stop = true; clearTimeout(id); };
  }, [value, locale, active, bare, tick]);

  useEffect(() => {
    if (bare || !active || value.trim().length < 3) return;
    let stop = false;
    const id = setTimeout(async () => {
      try {
        const res = await checkLT(value, locale);
        if (!stop && res) setLt(res);
      } catch {}                                       // hors ligne / bloqué : le dictionnaire local reste
    }, LT_PAUSE);
    return () => { stop = true; clearTimeout(id); };
  }, [value, locale, active, bare]);

  // Écrit dans le champ comme si la personne avait tapé (le onChange du parent est appelé normalement)
  const setValue = useCallback((v) => {
    const node = el.current;
    if (!node) return;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(node, v);
    node.dispatchEvent(new Event("input", { bubbles: true }));
  }, []);

  // Liste affichée : d'abord LanguageTool, puis les mots inconnus du dictionnaire local qu'il n'a pas relevés
  const ign = new Set(readIgnored());
  const items = [];
  for (const m of lt || []) {
    if (!value.includes(m.frag) || ign.has(m.frag)) continue;
    items.push({ key: `lt|${m.offset}|${m.frag}`, text: m.frag, sug: m.sug, title: m.message, offset: m.offset });
  }
  for (const l of mistakes) {
    if (ign.has(l.w) || items.some((i) => i.text.includes(l.w))) continue;
    items.push({ key: `w|${l.w}`, text: l.w, sug: l.sug, local: true });
  }
  const shown = items.slice(0, MAX_SHOWN);

  const replace = (it, s) => {
    if (it.local) return setValue(value.replace(WORD, (m) => (m === it.text ? s : m)));
    const at = value.substr(it.offset, it.text.length) === it.text ? it.offset : value.indexOf(it.text);   // le texte a pu bouger depuis la vérification
    if (at >= 0) setValue(value.slice(0, at) + s + value.slice(at + it.text.length));
  };
  const ignore = (w) => { saveIgnored(w); loadSpeller(locale).then((sp) => sp.add(w)).catch(() => {}).finally(() => setTick((n) => n + 1)); };

  if (bare) return <textarea ref={setRef} spellCheck lang={locale} autoCorrect="on" autoCapitalize="sentences" onFocus={onFocus} {...props} />;

  return (
    <>
      <textarea ref={setRef} spellCheck lang={locale} autoCorrect="on" autoCapitalize="sentences"
        onFocus={(e) => { setActive(true); onFocus?.(e); }} {...props} />
      {shown.length > 0 && (
        <div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-left font-sans font-normal">
          {shown.map((it) => (
            <span key={it.key} title={it.title || undefined} className="inline-flex items-center gap-1.5 rounded-md bg-red-500/10 border border-red-500/30 px-1.5 py-0.5">
              <span className="text-red-300 line-through decoration-red-400/70">{it.text}</span>
              {it.sug.map((s) => (
                <button key={s} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => replace(it, s)}
                  className="text-amber-300 hover:text-amber-200 hover:underline">{s}</button>
              ))}
              <button type="button" title={tr("spell.ignore")} aria-label={tr("spell.ignore")}
                onMouseDown={(e) => e.preventDefault()} onClick={() => ignore(it.text)}
                className="text-neutral-500 hover:text-white">✕</button>
            </span>
          ))}
          {lt && <a href="https://languagetool.org" target="_blank" rel="noopener" className="ml-auto text-[10px] text-neutral-600 hover:text-neutral-400">LanguageTool</a>}
        </div>
      )}
    </>
  );
});
export default SpellArea;
