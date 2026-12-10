"use client";
import { useLocale } from "@/lib/i18n/client";
import { findCountry, flagSrc } from "@/lib/countries";

// Au-dessus des boutons, sur toute leur largeur : logo et nom de l'église à gauche, drapeau et pays à droite
export default function ChurchBadge({ church, logo }) {
  const locale = useLocale();
  const pays = findCountry(church.country);
  const country = pays ? pays[locale === "en" ? "en" : "fr"] : church.country;
  return (
    <div className="flex w-full min-w-0 items-center gap-3">
      {logo && <img src={logo} alt="" className="h-10 max-w-20 shrink-0 object-contain" />}
      <div title={church.name} className="min-w-0 flex-1 truncate text-base font-medium">{church.name}</div>
      {country && (
        <div className="flex max-w-[45%] shrink-0 flex-col items-end gap-1">
          {pays && <img src={flagSrc(pays.code)} alt="" className="h-5 w-[27px] rounded-sm" />}
          <div title={country} className="max-w-full truncate text-sm leading-tight text-neutral-200">{country}</div>
        </div>
      )}
    </div>
  );
}
