// Pays proposés à la création du compte et dans les Paramètres.
// `code` = code ISO 3166-1 (aussi utilisé pour le drapeau, via flag-icons).
export interface Country {
  code: string;
  name: string;
  en: string;
  currency: string;
}

export const DEFAULT_COUNTRY = "MU";

// Maurice en premier (marché principal), puis par ordre alphabétique, « Autre » en dernier.
// Rodrigues a un code à part (XR, réservé à l'usage privé) pour ne pas être confondu avec Maurice.
const ALL: Country[] = [
  { code: "AF", name: "Afghanistan", en: "Afghanistan", currency: "AFN" },
  { code: "ZA", name: "Afrique du Sud", en: "South Africa", currency: "ZAR" },
  { code: "AL", name: "Albanie", en: "Albania", currency: "ALL" },
  { code: "DZ", name: "Algérie", en: "Algeria", currency: "DZD" },
  { code: "DE", name: "Allemagne", en: "Germany", currency: "EUR" },
  { code: "AO", name: "Angola", en: "Angola", currency: "AOA" },
  { code: "SA", name: "Arabie Saoudite", en: "Saudi Arabia", currency: "SAR" },
  { code: "AE", name: "Émirats Arabes Unis", en: "United Arab Emirates", currency: "AED" },
  { code: "AR", name: "Argentine", en: "Argentina", currency: "ARS" },
  { code: "AU", name: "Australie", en: "Australia", currency: "AUD" },
  { code: "AT", name: "Autriche", en: "Austria", currency: "EUR" },
  { code: "BE", name: "Belgique", en: "Belgium", currency: "EUR" },
  { code: "BJ", name: "Bénin", en: "Benin", currency: "XOF" },
  { code: "MM", name: "Birmanie", en: "Myanmar", currency: "MMK" },
  { code: "BO", name: "Bolivie", en: "Bolivia", currency: "BOB" },
  { code: "BR", name: "Brésil", en: "Brazil", currency: "BRL" },
  { code: "BF", name: "Burkina Faso", en: "Burkina Faso", currency: "XOF" },
  { code: "BI", name: "Burundi", en: "Burundi", currency: "BIF" },
  { code: "CM", name: "Cameroun", en: "Cameroon", currency: "XAF" },
  { code: "CA", name: "Canada", en: "Canada", currency: "CAD" },
  { code: "CL", name: "Chili", en: "Chile", currency: "CLP" },
  { code: "CN", name: "Chine", en: "China", currency: "CNY" },
  { code: "CO", name: "Colombie", en: "Colombia", currency: "COP" },
  { code: "CG", name: "Congo", en: "Congo", currency: "XAF" },
  { code: "KR", name: "Corée du Sud", en: "South Korea", currency: "KRW" },
  { code: "CI", name: "Côte d'Ivoire", en: "Ivory Coast", currency: "XOF" },
  { code: "CU", name: "Cuba", en: "Cuba", currency: "CUP" },
  { code: "DK", name: "Danemark", en: "Denmark", currency: "DKK" },
  { code: "EG", name: "Egypte", en: "Egypt", currency: "EGP" },
  { code: "ES", name: "Espagne", en: "Spain", currency: "EUR" },
  { code: "US", name: "États-Unis", en: "United States", currency: "USD" },
  { code: "ET", name: "Ethiopie", en: "Ethiopia", currency: "ETB" },
  { code: "FI", name: "Finlande", en: "Finland", currency: "EUR" },
  { code: "FR", name: "France", en: "France", currency: "EUR" },
  { code: "GA", name: "Gabon", en: "Gabon", currency: "XAF" },
  { code: "GH", name: "Ghana", en: "Ghana", currency: "GHS" },
  { code: "GR", name: "Grèce", en: "Greece", currency: "EUR" },
  { code: "GN", name: "Guinée", en: "Guinea", currency: "GNF" },
  { code: "HT", name: "Haïti", en: "Haiti", currency: "HTG" },
  { code: "HU", name: "Hongrie", en: "Hungary", currency: "HUF" },
  { code: "IN", name: "Inde", en: "India", currency: "INR" },
  { code: "ID", name: "Indonésie", en: "Indonesia", currency: "IDR" },
  { code: "IR", name: "Iran", en: "Iran", currency: "IRR" },
  { code: "IE", name: "Irlande", en: "Ireland", currency: "EUR" },
  { code: "IL", name: "Israël", en: "Israel", currency: "ILS" },
  { code: "IT", name: "Italie", en: "Italy", currency: "EUR" },
  { code: "JM", name: "Jamaïque", en: "Jamaica", currency: "JMD" },
  { code: "JP", name: "Japon", en: "Japan", currency: "JPY" },
  { code: "KE", name: "Kenya", en: "Kenya", currency: "KES" },
  { code: "RE", name: "La Réunion", en: "Reunion", currency: "EUR" },
  { code: "LB", name: "Liban", en: "Lebanon", currency: "LBP" },
  { code: "LU", name: "Luxembourg", en: "Luxembourg", currency: "EUR" },
  { code: "MG", name: "Madagascar", en: "Madagascar", currency: "MGA" },
  { code: "ML", name: "Mali", en: "Mali", currency: "XOF" },
  { code: "MA", name: "Maroc", en: "Morocco", currency: "MAD" },
  { code: "MQ", name: "Martinique", en: "Martinique", currency: "EUR" },
  { code: "MU", name: "Maurice", en: "Mauritius", currency: "MUR" },
  { code: "MR", name: "Mauritanie", en: "Mauritania", currency: "MRU" },
  { code: "MX", name: "Mexique", en: "Mexico", currency: "MXN" },
  { code: "MZ", name: "Mozambique", en: "Mozambique", currency: "MZN" },
  { code: "NA", name: "Namibie", en: "Namibia", currency: "NAD" },
  { code: "NE", name: "Niger", en: "Niger", currency: "XOF" },
  { code: "NG", name: "Nigeria", en: "Nigeria", currency: "NGN" },
  { code: "NO", name: "Norvège", en: "Norway", currency: "NOK" },
  { code: "NZ", name: "Nouvelle-Zélande", en: "New Zealand", currency: "NZD" },
  { code: "UG", name: "Ouganda", en: "Uganda", currency: "UGX" },
  { code: "PK", name: "Pakistan", en: "Pakistan", currency: "PKR" },
  { code: "NL", name: "Pays-Bas", en: "Netherlands", currency: "EUR" },
  { code: "PE", name: "Pérou", en: "Peru", currency: "PEN" },
  { code: "PH", name: "Philippines", en: "Philippines", currency: "PHP" },
  { code: "PL", name: "Pologne", en: "Poland", currency: "PLN" },
  { code: "PT", name: "Portugal", en: "Portugal", currency: "EUR" },
  { code: "CD", name: "RDC", en: "DR Congo", currency: "CDF" },
  { code: "DO", name: "République Dominicaine", en: "Dominican Republic", currency: "DOP" },
  { code: "XR", name: "Rodrigues", en: "Rodrigues", currency: "MUR" },
  { code: "RO", name: "Roumanie", en: "Romania", currency: "RON" },
  { code: "GB", name: "Royaume-Uni", en: "United Kingdom", currency: "GBP" },
  { code: "RW", name: "Rwanda", en: "Rwanda", currency: "RWF" },
  { code: "SN", name: "Sénégal", en: "Senegal", currency: "XOF" },
  { code: "SC", name: "Seychelles", en: "Seychelles", currency: "SCR" },
  { code: "SL", name: "Sierra Leone", en: "Sierra Leone", currency: "SLE" },
  { code: "SG", name: "Singapour", en: "Singapore", currency: "SGD" },
  { code: "SO", name: "Somalie", en: "Somalia", currency: "SOS" },
  { code: "SD", name: "Soudan", en: "Sudan", currency: "SDG" },
  { code: "SE", name: "Suède", en: "Sweden", currency: "SEK" },
  { code: "CH", name: "Suisse", en: "Switzerland", currency: "CHF" },
  { code: "TZ", name: "Tanzanie", en: "Tanzania", currency: "TZS" },
  { code: "TD", name: "Tchad", en: "Chad", currency: "XAF" },
  { code: "TG", name: "Togo", en: "Togo", currency: "XOF" },
  { code: "TN", name: "Tunisie", en: "Tunisia", currency: "TND" },
  { code: "TR", name: "Turquie", en: "Turkey", currency: "TRY" },
  { code: "UA", name: "Ukraine", en: "Ukraine", currency: "UAH" },
  { code: "UY", name: "Uruguay", en: "Uruguay", currency: "UYU" },
  { code: "VE", name: "Venezuela", en: "Venezuela", currency: "VES" },
  { code: "VN", name: "Vietnam", en: "Vietnam", currency: "VND" },
  { code: "ZW", name: "Zimbabwe", en: "Zimbabwe", currency: "USD" },
  { code: "XX", name: "Autre", en: "Other", currency: "USD" },
];
export const COUNTRIES: Country[] = [
  ...ALL.filter((c) => c.code === "MU"),
  ...ALL.filter((c) => c.code !== "MU" && c.code !== "XX").sort((a, b) => a.name.localeCompare(b.name, "fr")),
  ...ALL.filter((c) => c.code === "XX"),
];

export function isCountry(code: string | null | undefined): code is string {
  return !!code && COUNTRIES.some((c) => c.code === code);
}

export function countryName(code: string | null | undefined): string {
  return COUNTRIES.find((c) => c.code === code)?.name ?? code ?? "";
}
