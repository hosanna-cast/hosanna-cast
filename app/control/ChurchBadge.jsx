"use client";

// Au centre de l'en-tête : logo, « Nom de l'église, Ville » (le drapeau est dans FlagBackdrop)
export default function ChurchBadge({ church, logo }) {
  const full = [church.name, church.city].filter(Boolean).join(", ");
  return (
    <div className="flex min-w-0 items-center justify-center gap-1.5">
      {logo && <img src={logo} alt="" className="h-8 max-w-16 shrink-0 object-contain lg:h-10 lg:max-w-20" />}
      {/* un texte trop long passe à la ligne (2 lignes), puis finit par … */}
      <div title={full} className="min-w-0 max-w-full line-clamp-2 break-words text-sm font-medium leading-snug lg:text-base">{full}</div>
    </div>
  );
}
