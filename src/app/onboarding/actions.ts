"use server";

import { CURRENCIES } from "@/lib/currency";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fail, go, str } from "@/lib/form";
import { DEFAULT_COUNTRY, isCountry } from "@/lib/countries";
import { slugify } from "@/lib/slug";
import { getT } from "@/lib/lang";

/** La fiche membre du propriétaire: même email, aucun second compte ni mot de passe. */
async function addOwnerToTeam(slug: string, name: string, email: string) {
  const admin = createAdminClient();
  const { data: business } = await admin.from("businesses").select("id").eq("slug", slug).maybeSingle();
  if (!business) return;
  const { count } = await admin.from("staff").select("id", { count: "exact", head: true }).eq("business_id", business.id);
  if (count) return;
  const { error } = await admin.from("staff").insert({ business_id: business.id, name, email: email.toLowerCase() || null, color: "#2f8a63", active: true, bookable_online: true });
  if (error) console.error("[inscription] fiche du propriétaire", error.message);
}

export async function createBusiness(formData: FormData) {
  const t = await getT();
  const name = str(formData, "name");
  let slug = slugify(str(formData, "slug") || name);
  if (!name) go("/onboarding", "error", t.onboarding.errName);
  if (slug.length < 3) go("/onboarding", "error", t.onboarding.errSlug);

  const country = isCountry(str(formData, "country")) ? str(formData, "country") : DEFAULT_COUNTRY;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const fullName = (user.user_metadata?.full_name as string | undefined) ?? "";

  // Un ancien lien d'un autre établissement continue de rediriger vers lui: on ne le reprend pas
  const { data: former } = await createAdminClient().from("businesses").select("id").contains("old_slugs", [slug]).limit(1);
  if (former?.length) slug = `${slug.slice(0, 32)}-${Math.random().toString(36).slice(2, 5)}`;

  for (let attempt = 0; attempt < 2; attempt++) {
    const { error } = await supabase.rpc("create_business", {
      p_name: name,
      p_slug: slug,
      p_full_name: fullName,
    });
    if (!error) {
      // Le pays est enregistré juste après la création (ignoré sans bloquer si la colonne n'existe pas encore)
      await supabase.from("businesses").update({ country }).eq("slug", slug);
      const currency = str(formData, "currency");
      if (CURRENCIES.includes(currency)) await supabase.from("businesses").update({ currency }).eq("slug", slug);
      await addOwnerToTeam(slug, fullName || name, user.email ?? "");
      redirect("/dashboard");
    }
    if (error.code === "23505" && attempt === 0) {
      slug = `${slug.slice(0, 32)}-${Math.random().toString(36).slice(2, 5)}`;
      continue;
    }
    if (/déjà une entreprise/i.test(error.message)) redirect("/dashboard");
    fail("/onboarding", "Création", error);
  }
}
