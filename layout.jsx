import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isUserSuspended } from "@/lib/churchStatus";
import { ChurchProvider } from "@/lib/church";
import { normalizeRole } from "@/lib/roles";

export default async function ControlLayout({ children }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (user.app_metadata?.must_change_password) redirect("/change-password");   // première connexion : mot de passe à changer

  // les deux requêtes partent en même temps (au lieu de l'une après l'autre)
  const [{ data: m }, { data: profile }] = await Promise.all([
    supabase.from("memberships").select("role, churches(id, name, screen_token)").eq("user_id", user.id).limit(1).maybeSingle(),
    supabase.from("profiles").select("first_name, last_name").eq("user_id", user.id).maybeSingle(),
  ]);
  if (await isUserSuspended(user.id)) redirect("/suspended");
  if (!m?.churches) redirect("/onboarding");

  const { id, name, screen_token } = m.churches;
  // ville et pays : requête à part avec « * », pour qu'une colonne absente n'empêche jamais d'ouvrir la console
  const { data: place } = await supabase.from("churches").select("*").eq("id", id).maybeSingle();
  return (
    <ChurchProvider value={{ id, name, city: place?.city || "", country: place?.country || "", token: screen_token, role: normalizeRole(m.role), email: user.email, userId: user.id, superadmin: user.app_metadata?.superadmin === true, firstName: profile?.first_name || "", lastName: profile?.last_name || "" }}>
      {children}
    </ChurchProvider>
  );
}
