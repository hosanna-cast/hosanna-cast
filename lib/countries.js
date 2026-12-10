// ─── PAYS (code ISO → { fr, en }) ────────────────────────────────────────────
// Drapeaux : public/flags/<code>.svg (paquet flag-icons, licence MIT). Pour ajouter un pays : une ligne ici + son .svg.
// La base garde le nom français (Rodrigues et Maurice partagent le code « mu »).
export const PAYS_DATA = [
  { code: "af", fr: "Afghanistan", en: "Afghanistan" },
  { code: "za", fr: "Afrique du Sud", en: "South Africa" },
  { code: "al", fr: "Albanie", en: "Albania" },
  { code: "dz", fr: "Algérie", en: "Algeria" },
  { code: "de", fr: "Allemagne", en: "Germany" },
  { code: "ao", fr: "Angola", en: "Angola" },
  { code: "sa", fr: "Arabie Saoudite", en: "Saudi Arabia" },
  { code: "ae", fr: "Émirats Arabes Unis", en: "United Arab Emirates" },
  { code: "ar", fr: "Argentine", en: "Argentina" },
  { code: "au", fr: "Australie", en: "Australia" },
  { code: "at", fr: "Autriche", en: "Austria" },
  { code: "be", fr: "Belgique", en: "Belgium" },
  { code: "bj", fr: "Bénin", en: "Benin" },
  { code: "mm", fr: "Birmanie", en: "Myanmar" },
  { code: "bo", fr: "Bolivie", en: "Bolivia" },
  { code: "br", fr: "Brésil", en: "Brazil" },
  { code: "bf", fr: "Burkina Faso", en: "Burkina Faso" },
  { code: "bi", fr: "Burundi", en: "Burundi" },
  { code: "cm", fr: "Cameroun", en: "Cameroon" },
  { code: "ca", fr: "Canada", en: "Canada" },
  { code: "cl", fr: "Chili", en: "Chile" },
  { code: "cn", fr: "Chine", en: "China" },
  { code: "co", fr: "Colombie", en: "Colombia" },
  { code: "cg", fr: "Congo", en: "Congo" },
  { code: "kr", fr: "Corée du Sud", en: "South Korea" },
  { code: "ci", fr: "Côte d'Ivoire", en: "Ivory Coast" },
  { code: "cu", fr: "Cuba", en: "Cuba" },
  { code: "dk", fr: "Danemark", en: "Denmark" },
  { code: "eg", fr: "Egypte", en: "Egypt" },
  { code: "es", fr: "Espagne", en: "Spain" },
  { code: "us", fr: "États-Unis", en: "United States" },
  { code: "et", fr: "Ethiopie", en: "Ethiopia" },
  { code: "fi", fr: "Finlande", en: "Finland" },
  { code: "fr", fr: "France", en: "France" },
  { code: "ga", fr: "Gabon", en: "Gabon" },
  { code: "gh", fr: "Ghana", en: "Ghana" },
  { code: "gr", fr: "Grèce", en: "Greece" },
  { code: "gn", fr: "Guinée", en: "Guinea" },
  { code: "ht", fr: "Haïti", en: "Haiti" },
  { code: "hu", fr: "Hongrie", en: "Hungary" },
  { code: "in", fr: "Inde", en: "India" },
  { code: "id", fr: "Indonésie", en: "Indonesia" },
  { code: "ir", fr: "Iran", en: "Iran" },
  { code: "ie", fr: "Irlande", en: "Ireland" },
  { code: "il", fr: "Israël", en: "Israel" },
  { code: "it", fr: "Italie", en: "Italy" },
  { code: "jm", fr: "Jamaïque", en: "Jamaica" },
  { code: "jp", fr: "Japon", en: "Japan" },
  { code: "ke", fr: "Kenya", en: "Kenya" },
  { code: "lb", fr: "Liban", en: "Lebanon" },
  { code: "lu", fr: "Luxembourg", en: "Luxembourg" },
  { code: "mg", fr: "Madagascar", en: "Madagascar" },
  { code: "ml", fr: "Mali", en: "Mali" },
  { code: "ma", fr: "Maroc", en: "Morocco" },
  { code: "mq", fr: "Martinique", en: "Martinique" },
  { code: "mu", fr: "Maurice", en: "Mauritius" },
  { code: "mr", fr: "Mauritanie", en: "Mauritania" },
  { code: "mx", fr: "Mexique", en: "Mexico" },
  { code: "mz", fr: "Mozambique", en: "Mozambique" },
  { code: "na", fr: "Namibie", en: "Namibia" },
  { code: "ne", fr: "Niger", en: "Niger" },
  { code: "ng", fr: "Nigeria", en: "Nigeria" },
  { code: "no", fr: "Norvège", en: "Norway" },
  { code: "nz", fr: "Nouvelle-Zélande", en: "New Zealand" },
  { code: "ug", fr: "Ouganda", en: "Uganda" },
  { code: "pk", fr: "Pakistan", en: "Pakistan" },
  { code: "nl", fr: "Pays-Bas", en: "Netherlands" },
  { code: "pe", fr: "Pérou", en: "Peru" },
  { code: "ph", fr: "Philippines", en: "Philippines" },
  { code: "pl", fr: "Pologne", en: "Poland" },
  { code: "pt", fr: "Portugal", en: "Portugal" },
  { code: "cd", fr: "RDC", en: "DR Congo" },
  { code: "do", fr: "République Dominicaine", en: "Dominican Republic" },
  { code: "mu", fr: "Rodrigues", en: "Rodrigues" },
  { code: "ro", fr: "Roumanie", en: "Romania" },
  { code: "gb", fr: "Royaume-Uni", en: "United Kingdom" },
  { code: "rw", fr: "Rwanda", en: "Rwanda" },
  { code: "sn", fr: "Sénégal", en: "Senegal" },
  { code: "sl", fr: "Sierra Leone", en: "Sierra Leone" },
  { code: "sg", fr: "Singapour", en: "Singapore" },
  { code: "so", fr: "Somalie", en: "Somalia" },
  { code: "sd", fr: "Soudan", en: "Sudan" },
  { code: "se", fr: "Suède", en: "Sweden" },
  { code: "ch", fr: "Suisse", en: "Switzerland" },
  { code: "tz", fr: "Tanzanie", en: "Tanzania" },
  { code: "td", fr: "Tchad", en: "Chad" },
  { code: "tg", fr: "Togo", en: "Togo" },
  { code: "tn", fr: "Tunisie", en: "Tunisia" },
  { code: "tr", fr: "Turquie", en: "Turkey" },
  { code: "ua", fr: "Ukraine", en: "Ukraine" },
  { code: "uy", fr: "Uruguay", en: "Uruguay" },
  { code: "ve", fr: "Venezuela", en: "Venezuela" },
  { code: "vn", fr: "Vietnam", en: "Vietnam" },
  { code: "zw", fr: "Zimbabwe", en: "Zimbabwe" },
  { code: "xx", fr: "Autre", en: "Other" },   // pays absent de la liste (drapeau neutre public/flags/xx.svg, pas d'indicatif)
];

const norm = (s) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

// retrouve un pays à partir du nom enregistré (français ou anglais, avec ou sans accents : anciennes inscriptions saisies à la main)
export const findCountry = (name) => {
  const n = norm(name);
  return n ? PAYS_DATA.find((p) => norm(p.fr) === n || norm(p.en) === n) || null : null;
};

export const searchCountries = (query, locale) => {
  const lang = locale === "en" ? "en" : "fr";
  const n = norm(query);
  // « Autre » toujours en dernier
  return PAYS_DATA.filter((p) => norm(p[lang]).includes(n)).sort((a, b) => (a.code === "xx") - (b.code === "xx") || a[lang].localeCompare(b[lang], lang));
};

export const flagSrc = (code) => `/flags/${code}.svg`;

// ─── INDICATIFS TÉLÉPHONIQUES (code ISO → indicatif, sans « + ») ─────────────
const DIAL = {
  af: "93", za: "27", al: "355", dz: "213", de: "49", ao: "244", sa: "966", ae: "971", ar: "54", au: "61", at: "43", be: "32",
  bj: "229", mm: "95", bo: "591", br: "55", bf: "226", bi: "257", cm: "237", ca: "1", cl: "56", cn: "86", co: "57", cg: "242",
  kr: "82", ci: "225", cu: "53", dk: "45", eg: "20", es: "34", us: "1", et: "251", fi: "358", fr: "33", ga: "241", gh: "233",
  gr: "30", gn: "224", ht: "509", hu: "36", in: "91", id: "62", ir: "98", ie: "353", il: "972", it: "39", jm: "1876", jp: "81",
  ke: "254", lb: "961", lu: "352", mg: "261", ml: "223", ma: "212", mq: "596", mu: "230", mr: "222", mx: "52", mz: "258", na: "264",
  ne: "227", ng: "234", no: "47", nz: "64", ug: "256", pk: "92", nl: "31", pe: "51", ph: "63", pl: "48", pt: "351", cd: "243",
  do: "1809", ro: "40", gb: "44", rw: "250", sn: "221", sl: "232", sg: "65", so: "252", sd: "249", se: "46", ch: "41", tz: "255",
  td: "235", tg: "228", tn: "216", tr: "90", ua: "380", uy: "598", ve: "58", vn: "84", zw: "263",
};
export const dialOf = (code) => DIAL[code] || "";

// Le numéro est saisi avec son indicatif dans le même champ : « +230 5712 3456 ».
// splitPhone retrouve l'indicatif connu le plus long au début (prefer = pays déjà choisi quand deux pays partagent l'indicatif).
export const splitPhone = (value, prefer) => {
  const v = (value || "").trim();
  if (!v.startsWith("+")) return { code: null, dial: "", rest: v };
  const digits = v.replace(/\D/g, "");
  let best = null;
  for (const [code, dial] of Object.entries(DIAL)) {
    if (digits.startsWith(dial) && (!best || dial.length > best.dial.length || (dial.length === best.dial.length && code === prefer))) best = { code, dial };
  }
  if (!best) return { code: null, dial: "", rest: v.slice(1).trim() };
  // retire « +<indicatif> » en sautant les espaces éventuels entre les chiffres
  let i = 1, n = 0;
  while (i < v.length && n < best.dial.length) { if (/\d/.test(v[i])) n++; i++; }
  return { ...best, rest: v.slice(i).trim() };
};

// numéro prêt à enregistrer : « » si rien après l'indicatif ; sans « + », on ajoute l'indicatif par défaut (0 de tête retiré)
export const cleanPhone = (value, defaultDial) => {
  const v = (value || "").trim().replace(/[^\d+\s().-]/g, "").slice(0, 30);
  if (v.startsWith("+")) {
    const { dial, rest } = splitPhone(v);
    if (dial ? !rest.replace(/\D/g, "") : v.replace(/\D/g, "").length < 4) return "";
    return v;
  }
  if (v.startsWith("00")) return cleanPhone("+" + v.slice(2), defaultDial);
  const d = v.replace(/\D/g, "").replace(/^0+/, "");
  if (!d) return "";
  return defaultDial ? `+${defaultDial} ${v.replace(/^[\s0]+/, "")}` : v;
};

// chiffres pour wa.me (sans numéro : WhatsApp ouvre le choix du contact)
export const waDigits = (value, defaultDial) => cleanPhone(value, defaultDial).replace(/\D/g, "");
