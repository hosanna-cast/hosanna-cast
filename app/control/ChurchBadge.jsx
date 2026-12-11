"use client";

// Au-dessus des boutons (tout en haut sur téléphone) : logo, « Nom de l'église, Ville » (le drapeau est dans FlagBackdrop)
export default function ChurchBadge({ church, logo }) {
  const full = [church.name, church.city].filter(Boolean).join(", ");
  return (
    <div className="flex w-full min-w-0 items-center gap-1.5">
      {logo && <img src={logo} alt="" className="h-8 max-w-16 shrink-0 object-contain lg:h-10 lg:max-w-20" />}
      {/* un texte trop long passe sur 2 lignes, puis finit par … */}
      <div title={full} className="min-w-0 line-clamp-2 break-words text-sm font-medium leading-snug lg:text-base">{full}</div>
    </div>
  );
}
