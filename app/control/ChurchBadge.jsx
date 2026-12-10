"use client";
import { useLocale } from "@/lib/i18n/client";
import { findCountry, flagSrc } from "@/lib/countries";

// Au-dessus des boutons : logo de l'église (celui de l'Administration), nom, ville et drapeau du pays
export default function ChurchBadge({ church, logo }) {
  const locale = useLocale();
  const pays = findCountry(church.country);
  const country = pays ? pays[locale === "en" ? "en" : "fr"] : church.country;
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      {logo && <img src={logo} alt="" className="h-9 sm:h-10 max-w-20 shrink-0 object-contain" />}
      <div className="min-w-0 leading-tight">
        <div title={church.name} className="truncate text-sm sm:text-base font-medium">{church.name}</div>
        {(church.city || country) && <div title={church.city || country} className="truncate text-xs text-neutral-400">{church.city || country}</div>}
      </div>
      {pays && <img src={flagSrc(pays.code)} alt={country} title={country} className="h-5 w-[27px] shrink-0 rounded-sm" />}
    </div>
  );
}
