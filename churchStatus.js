// Côté serveur uniquement. Tant que superadmin-eglises.sql n'est pas exécuté, toute église est considérée active.
import { createAdminClient } from "@/lib/supabase/admin";

export async function isChurchDisabled(churchId) {
  const db = createAdminClient();
  if (!db) return false;
  const { data } = await db.from("church_status").select("church_id").eq("church_id", churchId).maybeSingle();
  return !!data;
}

// Lu avec la clé service : une fois l'église désactivée, les règles d'accès peuvent masquer l'adhésion à son membre
export async function isUserSuspended(userId) {
  const db = createAdminClient();
  if (!db) return false;
  const { data } = await db.from("memberships").select("church_id").eq("user_id", userId).limit(1).maybeSingle();
  return data ? isChurchDisabled(data.church_id) : false;
}
