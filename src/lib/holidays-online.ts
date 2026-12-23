import "server-only";
import type { Holiday } from "@/lib/holidays";

export type OnlineResult = { ok: true; items: Holiday[] } | { ok: false; error: string };

// La Réunion n'est pas un pays dans les bases en ligne : on utilise la liste de la France.
const ONLINE_CODE: Record<string, string> = { RE: "FR" };

/**
 * Liste officielle des jours fériés d'un pays, récupérée sur internet (API publique gratuite Nager.Date).
 * Ne renvoie que les jours fériés valables dans tout le pays. Aucune clé n'est nécessaire.
 */
export async function fetchPublicHolidays(country: string, year: number): Promise<OnlineResult> {
  const code = country === "XR" ? "MU" : (ONLINE_CODE[country] ?? country);
  try {
    const res = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/${encodeURIComponent(code)}`, {
      next: { revalidate: 86_400 },
      signal: AbortSignal.timeout(7000),
    });
    if (res.status === 404 || res.status === 204) {
      return { ok: false, error: "Ce pays n'est pas disponible dans la recherche en ligne. Utilisez la liste intégrée ou ajoutez les jours à la main." };
    }
    if (!res.ok) return { ok: false, error: "Le service de jours fériés ne répond pas pour le moment. Réessayez plus tard." };

    const raw = (await res.json()) as { date?: string; localName?: string; name?: string; global?: boolean }[];
    const seen = new Set<string>();
    const items = raw
      .filter((h) => h.global !== false && typeof h.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(h.date))
      .map((h) => ({ date: h.date as string, name: (h.localName || h.name || "Jour férié").slice(0, 100) }))
      .filter((h) => (seen.has(h.date) ? false : (seen.add(h.date), true)))
      .sort((a, b) => a.date.localeCompare(b.date));
    if (!items.length) return { ok: false, error: "Aucune donnée trouvée en ligne pour ce pays et cette année." };
    return { ok: true, items };
  } catch {
    return { ok: false, error: "Impossible de joindre le service de jours fériés. Vérifiez la connexion et réessayez." };
  }
}
