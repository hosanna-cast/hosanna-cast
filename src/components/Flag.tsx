/** Drapeau d'un pays (image, donc visible aussi sous Windows). Nécessite le paquet `flag-icons`. */
export function Flag({ code, className = "" }: { code: string; className?: string }) {
  return <span className={`fi fi-${code === "XR" ? "mu" : code.toLowerCase()} shrink-0 rounded-[3px] text-xl ${className}`} aria-hidden="true" />;
}
