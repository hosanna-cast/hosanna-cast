import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isUserSuspended } from "@/lib/churchStatus";
import { isAdmin } from "@/lib/roles";
import AdminPanel from "./AdminPanel";

// Espace Administration : réservé aux administrateurs (les autres sont renvoyés à la console)
export default async function AdminPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  if (user.app_metadata?.must_change_password) redirect("/change-password");

  const { data: m } = await supabase
    .from("memberships").select("role, churches(id, name, screen_token)").eq("user_id", user.id).limit(1).maybeSingle();
  if (await isUserSuspended(user.id)) redirect("/suspended");
  if (!m?.churches) redirect("/onboarding");
  if (!isAdmin(m.role)) redirect("/control");

  const { data: cs } = await supabase.from("church_settings").select("default_locale").eq("church_id", m.churches.id).maybeSingle();
  // pays : requête à part avec « * » (même principe que la console)
  const { data: place } = await supabase.from("churches").select("*").eq("id", m.churches.id).maybeSingle();
  return <AdminPanel defaultCountry={place?.country || ""} defaultCity={place?.city || ""} churchName={m.churches.name} churchId={m.churches.id} token={m.churches.screen_token} defaultLocale={cs?.default_locale || "fr"} />;
}
