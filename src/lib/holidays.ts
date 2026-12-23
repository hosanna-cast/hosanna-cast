// Jours fériés intégrés (sans internet) pour les pays de la liste.
// Les règles sont fixes (date fixe, Pâques, « 3e lundi de… »). Les fêtes religieuses ou nationales
// décidées chaque année (Eid, Divali, etc.) ne se calculent pas : elles ne sont PAS ici.
// Les jours de remplacement (férié tombant un week-end) ne sont pas gérés : tout reste modifiable à l'ajout.

export interface Holiday {
  date: string; // "YYYY-MM-DD"
  name: string;
}

type Rule =
  | { k: "fixed"; m: number; d: number; name: string }
  | { k: "easter"; off: number; name: string }
  | { k: "nth"; m: number; wd: number; n: number; name: string } // n = 1..4, ou -1 pour le dernier
  | { k: "before"; m: number; d: number; wd: number; name: string } // dernier `wd` strictement avant le jour m/d
  | { k: "custom"; name: string; at: (year: number) => [number, number] };

const fx = (m: number, d: number, name: string): Rule => ({ k: "fixed", m, d, name });
const ea = (off: number, name: string): Rule => ({ k: "easter", off, name });
const nth = (m: number, wd: number, n: number, name: string): Rule => ({ k: "nth", m, wd, n, name });

const MON = 1;
const THU = 4;

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** Dimanche de Pâques (calendrier grégorien) */
export function easterSunday(year: number): [number, number] {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return [month, day];
}

function weekdayUtc(y: number, m: number, d: number): number {
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function nthWeekday(y: number, m: number, wd: number, n: number): number {
  if (n > 0) {
    const first = weekdayUtc(y, m, 1);
    return 1 + ((wd - first + 7) % 7) + (n - 1) * 7;
  }
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return last - ((weekdayUtc(y, m, last) - wd + 7) % 7);
}

function resolve(r: Rule, year: number): Holiday {
  switch (r.k) {
    case "fixed":
      return { date: ymd(year, r.m, r.d), name: r.name };
    case "easter": {
      const [m, d] = easterSunday(year);
      const t = new Date(Date.UTC(year, m - 1, d + r.off));
      return { date: ymd(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()), name: r.name };
    }
    case "nth":
      return { date: ymd(year, r.m, nthWeekday(year, r.m, r.wd, r.n)), name: r.name };
    case "before": {
      let d = r.d - 1;
      while (weekdayUtc(year, r.m, d) !== r.wd) d--;
      return { date: ymd(year, r.m, d), name: r.name };
    }
    case "custom": {
      const [m, d] = r.at(year);
      return { date: ymd(year, m, d), name: r.name };
    }
  }
}

const CHRISTMAS: Rule[] = [fx(12, 25, "Noël")];

const FRANCE: Rule[] = [
  fx(1, 1, "Jour de l'An"),
  ea(1, "Lundi de Pâques"),
  fx(5, 1, "Fête du Travail"),
  fx(5, 8, "Victoire 1945"),
  ea(39, "Ascension"),
  ea(50, "Lundi de Pentecôte"),
  fx(7, 14, "Fête nationale"),
  fx(8, 15, "Assomption"),
  fx(11, 1, "Toussaint"),
  fx(11, 11, "Armistice 1918"),
  ...CHRISTMAS,
];

const RULES: Record<string, Rule[]> = {
  MU: [
    fx(1, 1, "Jour de l'An"),
    fx(1, 2, "Lendemain du Jour de l'An"),
    fx(2, 1, "Abolition de l'esclavage"),
    fx(3, 12, "Fête nationale"),
    fx(5, 1, "Fête du Travail"),
    fx(8, 15, "Assomption"),
    fx(11, 1, "Toussaint"),
    fx(11, 2, "Arrivée des travailleurs engagés"),
    ...CHRISTMAS,
  ],
  FR: FRANCE,
  RE: [...FRANCE, fx(12, 20, "Abolition de l'esclavage")],
  MG: [
    fx(1, 1, "Jour de l'An"),
    fx(3, 29, "Commémoration de 1947"),
    ea(1, "Lundi de Pâques"),
    fx(5, 1, "Fête du Travail"),
    ea(39, "Ascension"),
    ea(50, "Lundi de Pentecôte"),
    fx(6, 26, "Fête de l'Indépendance"),
    fx(8, 15, "Assomption"),
    fx(11, 1, "Toussaint"),
    ...CHRISTMAS,
  ],
  SC: [
    fx(1, 1, "Jour de l'An"),
    fx(1, 2, "Lendemain du Jour de l'An"),
    ea(-2, "Vendredi saint"),
    ea(-1, "Samedi de Pâques"),
    ea(1, "Lundi de Pâques"),
    fx(5, 1, "Fête du Travail"),
    ea(60, "Fête-Dieu"),
    fx(6, 18, "Fête de la Constitution"),
    fx(6, 29, "Fête de l'Indépendance"),
    fx(8, 15, "Assomption"),
    fx(11, 1, "Toussaint"),
    fx(12, 8, "Immaculée Conception"),
    ...CHRISTMAS,
  ],
  GB: [
    fx(1, 1, "Jour de l'An"),
    ea(-2, "Vendredi saint"),
    ea(1, "Lundi de Pâques"),
    nth(5, MON, 1, "Early May bank holiday"),
    nth(5, MON, -1, "Spring bank holiday"),
    nth(8, MON, -1, "Summer bank holiday"),
    ...CHRISTMAS,
    fx(12, 26, "Boxing Day"),
  ],
  DE: [
    fx(1, 1, "Neujahr"),
    ea(-2, "Karfreitag"),
    ea(1, "Ostermontag"),
    fx(5, 1, "Tag der Arbeit"),
    ea(39, "Christi Himmelfahrt"),
    ea(50, "Pfingstmontag"),
    fx(10, 3, "Tag der Deutschen Einheit"),
    fx(12, 25, "1. Weihnachtstag"),
    fx(12, 26, "2. Weihnachtstag"),
  ],
  ES: [
    fx(1, 1, "Año Nuevo"),
    fx(1, 6, "Epifanía del Señor"),
    ea(-2, "Viernes Santo"),
    fx(5, 1, "Fiesta del Trabajo"),
    fx(8, 15, "Asunción de la Virgen"),
    fx(10, 12, "Fiesta Nacional de España"),
    fx(11, 1, "Todos los Santos"),
    fx(12, 6, "Día de la Constitución"),
    fx(12, 8, "Inmaculada Concepción"),
    fx(12, 25, "Navidad"),
  ],
  IT: [
    fx(1, 1, "Capodanno"),
    fx(1, 6, "Epifania"),
    ea(1, "Lunedì dell'Angelo"),
    fx(4, 25, "Festa della Liberazione"),
    fx(5, 1, "Festa del Lavoro"),
    fx(6, 2, "Festa della Repubblica"),
    fx(8, 15, "Ferragosto"),
    fx(11, 1, "Ognissanti"),
    fx(12, 8, "Immacolata Concezione"),
    fx(12, 25, "Natale"),
    fx(12, 26, "Santo Stefano"),
  ],
  PT: [
    fx(1, 1, "Ano Novo"),
    ea(-2, "Sexta-feira Santa"),
    ea(0, "Páscoa"),
    fx(4, 25, "Dia da Liberdade"),
    fx(5, 1, "Dia do Trabalhador"),
    ea(60, "Corpo de Deus"),
    fx(6, 10, "Dia de Portugal"),
    fx(8, 15, "Assunção de Nossa Senhora"),
    fx(10, 5, "Implantação da República"),
    fx(11, 1, "Todos os Santos"),
    fx(12, 1, "Restauração da Independência"),
    fx(12, 8, "Imaculada Conceição"),
    fx(12, 25, "Natal"),
  ],
  BE: [
    fx(1, 1, "Jour de l'An"),
    ea(1, "Lundi de Pâques"),
    fx(5, 1, "Fête du Travail"),
    ea(39, "Ascension"),
    ea(50, "Lundi de Pentecôte"),
    fx(7, 21, "Fête nationale"),
    fx(8, 15, "Assomption"),
    fx(11, 1, "Toussaint"),
    fx(11, 11, "Armistice"),
    ...CHRISTMAS,
  ],
  CH: [
    fx(1, 1, "Nouvel An"),
    ea(-2, "Vendredi saint"),
    ea(1, "Lundi de Pâques"),
    ea(39, "Ascension"),
    ea(50, "Lundi de Pentecôte"),
    fx(8, 1, "Fête nationale suisse"),
    fx(12, 25, "Noël"),
    fx(12, 26, "Saint-Étienne"),
  ],
  NL: [
    fx(1, 1, "Nieuwjaarsdag"),
    ea(-2, "Goede Vrijdag"),
    ea(0, "Eerste Paasdag"),
    ea(1, "Tweede Paasdag"),
    { k: "custom", name: "Koningsdag", at: (y) => (weekdayUtc(y, 4, 27) === 0 ? [4, 26] : [4, 27]) },
    fx(5, 5, "Bevrijdingsdag"),
    ea(39, "Hemelvaartsdag"),
    ea(49, "Eerste Pinksterdag"),
    ea(50, "Tweede Pinksterdag"),
    fx(12, 25, "Eerste Kerstdag"),
    fx(12, 26, "Tweede Kerstdag"),
  ],
  IE: [
    fx(1, 1, "Jour de l'An"),
    { k: "custom", name: "Saint Brigid's Day", at: (y) => (weekdayUtc(y, 2, 1) === 5 ? [2, 1] : [2, nthWeekday(y, 2, MON, 1)]) },
    fx(3, 17, "Saint Patrick's Day"),
    ea(1, "Lundi de Pâques"),
    nth(5, MON, 1, "May bank holiday"),
    nth(6, MON, 1, "June bank holiday"),
    nth(8, MON, 1, "August bank holiday"),
    nth(10, MON, -1, "October bank holiday"),
    ...CHRISTMAS,
    fx(12, 26, "Saint Stephen's Day"),
  ],
  US: [
    fx(1, 1, "Jour de l'An"),
    nth(1, MON, 3, "Martin Luther King Jr. Day"),
    nth(2, MON, 3, "Presidents' Day"),
    nth(5, MON, -1, "Memorial Day"),
    fx(6, 19, "Juneteenth"),
    fx(7, 4, "Fête de l'Indépendance"),
    nth(9, MON, 1, "Labor Day"),
    nth(10, MON, 2, "Columbus Day"),
    fx(11, 11, "Veterans Day"),
    nth(11, THU, 4, "Thanksgiving"),
    ...CHRISTMAS,
  ],
  CA: [
    fx(1, 1, "Jour de l'An"),
    ea(-2, "Vendredi saint"),
    { k: "before", m: 5, d: 25, wd: MON, name: "Fête de la Reine / Victoria Day" },
    fx(7, 1, "Fête du Canada"),
    nth(9, MON, 1, "Fête du Travail"),
    fx(9, 30, "Journée de la vérité et de la réconciliation"),
    nth(10, MON, 2, "Action de grâce"),
    fx(11, 11, "Jour du Souvenir"),
    ...CHRISTMAS,
    fx(12, 26, "Lendemain de Noël"),
  ],
  BR: [
    fx(1, 1, "Confraternização Universal"),
    ea(-2, "Sexta-feira Santa"),
    fx(4, 21, "Tiradentes"),
    fx(5, 1, "Dia do Trabalho"),
    ea(60, "Corpus Christi"),
    fx(9, 7, "Independência do Brasil"),
    fx(10, 12, "Nossa Senhora Aparecida"),
    fx(11, 2, "Finados"),
    fx(11, 15, "Proclamação da República"),
    fx(11, 20, "Consciência Negra"),
    fx(12, 25, "Natal"),
  ],
  AU: [
    fx(1, 1, "Jour de l'An"),
    fx(1, 26, "Australia Day"),
    ea(-2, "Vendredi saint"),
    ea(-1, "Samedi de Pâques"),
    ea(1, "Lundi de Pâques"),
    fx(4, 25, "Anzac Day"),
    ...CHRISTMAS,
    fx(12, 26, "Boxing Day"),
  ],
  NZ: [
    fx(1, 1, "Jour de l'An"),
    fx(1, 2, "Lendemain du Jour de l'An"),
    fx(2, 6, "Waitangi Day"),
    ea(-2, "Vendredi saint"),
    ea(1, "Lundi de Pâques"),
    fx(4, 25, "Anzac Day"),
    nth(6, MON, 1, "Anniversaire du souverain"),
    nth(10, MON, 4, "Labour Day"),
    ...CHRISTMAS,
    fx(12, 26, "Boxing Day"),
  ],
  ZA: [
    fx(1, 1, "Jour de l'An"),
    fx(3, 21, "Human Rights Day"),
    ea(-2, "Vendredi saint"),
    ea(1, "Family Day"),
    fx(4, 27, "Freedom Day"),
    fx(5, 1, "Fête du Travail"),
    fx(6, 16, "Youth Day"),
    fx(8, 9, "Women's Day"),
    fx(9, 24, "Heritage Day"),
    fx(12, 16, "Day of Reconciliation"),
    ...CHRISTMAS,
    fx(12, 26, "Day of Goodwill"),
  ],
};

/** Ce que la liste intégrée ne contient pas (affiché sous la liste). */
export const COUNTRY_NOTES: Record<string, string> = {
  MU: "Les fêtes mobiles (Eid, Divali, Maha Shivaratree, Ganesh Chaturthi, Thaipoosam Cavadee, Ugadi, Nouvel An chinois) sont fixées chaque année par le gouvernement : ajoutez-les à la main une fois les dates officielles publiées, ou utilisez la recherche en ligne.",
  CH: "Les jours fériés suisses varient selon les cantons : seuls les plus courants sont listés.",
  DE: "Seuls les jours fériés nationaux sont listés : chaque Land en ajoute d'autres.",
  ES: "Seuls les jours fériés nationaux sont listés : chaque communauté en ajoute d'autres.",
  GB: "Jours fériés d'Angleterre et du Pays de Galles. L'Écosse et l'Irlande du Nord en ont d'autres.",
  AU: "Jours nationaux seulement : chaque État a aussi ses propres jours fériés.",
  NZ: "Matariki (date variable chaque année) n'est pas inclus : ajoutez-le à la main.",
  CA: "Jours fédéraux et les plus courants : les provinces diffèrent.",
  US: "Jours fériés fédéraux : chaque État peut en ajouter ou en retirer.",
  BR: "Jours nationaux seulement : le Carnaval et les fêtes locales ne sont pas inclus.",
  MG: "Vérifiez les fêtes religieuses mobiles et les jours décidés par le gouvernement.",
  SC: "Vérifiez les dates sur la liste officielle avant de les ajouter.",
};

/** Jours fériés d'un pays pour une année, triés par date. Liste vide si le pays n'est pas géré. */
export function holidaysFor(country: string, year: number): Holiday[] {
  const rules = RULES[country === "XR" ? "MU" : country];
  if (!rules) return [];
  const seen = new Set<string>();
  return rules
    .map((r) => resolve(r, year))
    .filter((h) => (seen.has(h.date) ? false : (seen.add(h.date), true)))
    .sort((a, b) => a.date.localeCompare(b.date));
}
