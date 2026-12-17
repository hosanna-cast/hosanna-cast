import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/config";

/** Liens du client : gérer son rendez-vous (annuler / reporter) et en prendre un autre. Vide en cas d'erreur. */
export async function clientLinks(appointmentId: string): Promise<{ manageUrl?: string; bookUrl?: string }> {
  try {
    const admin = createAdminClient();
    const { data: appt } = await admin.from("appointments").select("business_id, starts_at").eq("id", appointmentId).maybeSingle();
    if (!appt) return {};
    const { data: business } = await admin.from("businesses").select("slug").eq("id", appt.business_id).maybeSingle();
    const bookUrl = business?.slug ? `${siteUrl()}/book/${business.slug}` : undefined;

    const expires = new Date(new Date(appt.starts_at).getTime() + 24 * 3_600_000).toISOString();
    const { data: found } = await admin
      .from("reminders")
      .select("token")
      .eq("appointment_id", appointmentId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    let token = found?.token as string | undefined;
    if (token) {
      await admin.from("reminders").update({ token_expires_at: expires }).eq("token", token);
    } else {
      // Pas de rappel pour ce rendez-vous : ligne « annulée » (jamais envoyée) qui sert seulement à porter le lien
      const { data, error } = await admin
        .from("reminders")
        .insert({
          business_id: appt.business_id,
          appointment_id: appointmentId,
          channel: "email",
          status: "cancelled",
          send_at: new Date().toISOString(),
          token_expires_at: expires,
        })
        .select("token")
        .single();
      if (error) console.error("[client link]", error.message);
      token = data?.token as string | undefined;
    }
    return { manageUrl: token ? `${siteUrl()}/rdv/${token}` : undefined, bookUrl };
  } catch (e) {
    console.error("[client link]", e);
    return {};
  }
}
