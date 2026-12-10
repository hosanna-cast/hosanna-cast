"use client";

// Au-dessus des boutons, sur une ligne : logo, « Nom de l'église, Ville » (le drapeau est dans FlagBackdrop)
export default function ChurchBadge({ church, logo }) {
  const full = [church.name, church.city].filter(Boolean).join(", ");
  return (
    <div className="flex w-full min-w-0 items-center gap-1.5">
      {logo && <img src={logo} alt="" className="h-10 max-w-20 shrink-0 object-contain" />}
      {/* même police pour le nom et la ville ; un texte trop long finit par … */}
      <div title={full} className="flex min-w-0 text-base font-medium">
        <span className="truncate">{church.name}</span>
        {church.city && <span className="max-w-[40%] shrink-0 truncate whitespace-pre">, {church.city}</span>}
      </div>
    </div>
  );
}
